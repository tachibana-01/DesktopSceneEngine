import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ProductionLauncherFacade, type LauncherBootstrapSnapshot, type LauncherDisplay, type LauncherDisplayCatalog } from './ProductionLauncherFacade.ts';
import { ProductionLauncherController, type LauncherIdentifyFeedback, type LauncherSessionActionFeedback, type ProductionLauncherState } from './ProductionLauncherController.ts';
import type { LauncherLanguageFeedback } from './ProductionLauncherController.ts';
import type { LauncherLanguage } from './ProductionLauncherFacade.ts';
import { ProductionLauncherSettings } from './ProductionLauncherSettings.tsx';
import { launcherCopy, launcherLanguageFeedback, launcherLocale, launcherSessionActionMessage } from './launcherLanguage.ts';
import { launcherSessionPresentation, launcherDisplayAction, type LauncherSessionPresentation, type LauncherDisplayAction } from './launcherSessionPresentation.ts';
import { prepareProductWindow, productWindowContext, useProductPresentation } from './productWindowHost.ts';
import { ProductTitleBar } from './ProductTitleBar.tsx';
import { FrozenProductHide } from './ShellTitleBar.tsx';
import { FieldworkIdentify } from './FieldworkIdentify.tsx';
import { translateSession } from './sessionLanguage.tsx';
import { WindowArt } from './themes/WindowArt.tsx';
import './productionLauncher.css';

const numberLabel = (n: number) => String(n).padStart(2, '0');

function displayName(display: LauncherDisplay, language: LauncherLanguage) {
  const label = display.friendlyName.trim();
  if (label && !/[\\\x00-\x1f\x7f]/.test(label) && !/^(?:dse-display-id:|(?:display|monitor)#|display\s*\d+$)/i.test(label)) return label;
  return launcherCopy(language).display + ' ' + display.displayNumber;
}

function useLauncherHide(allowed: boolean, generation: string | null) {
  const [eligibleGeneration, setEligibleGeneration] = useState<string | null>(null);
  useLayoutEffect(() => {
    const context = productWindowContext();
    if (!context || context.generation !== generation) return;
    const receive = ({data}: {data: unknown}) => {
      if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 4) return;
      if (!('kind' in data) || data.kind !== 'launcher-hide-state' || !('version' in data) || data.version !== 1
          || !('generation' in data) || data.generation !== context.generation
          || !('eligible' in data) || typeof data.eligible !== 'boolean') return;
      setEligibleGeneration(data.eligible ? context.generation : null);
    };
    context.bridge.addEventListener('message', receive);
    return () => context.bridge.removeEventListener('message', receive);
  }, [generation]);
  if (!allowed || !generation || eligibleGeneration !== generation) return undefined;
  return () => {
    const context = productWindowContext();
    if (context?.generation === generation && !document.querySelector('dialog:modal')) {
      context.bridge.postMessage({kind: 'launcher-hide-request', version: 1, generation});
    }
  };
}
type BootstrapFacts = Omit<LauncherBootstrapSnapshot, 'displayEnumeration'>;
function RegistrationFact({ session, starting = false, language }: { session?: LauncherSessionPresentation; starting?: boolean; language: LauncherLanguage }) {
  const copy = launcherCopy(language);
  const label = !session ? starting ? copy.starting : copy.noRegisteredSession : session.status === 'ACTIVE' ? copy.active
    : session.status === 'DISCONNECTED' ? copy.disconnected : session.status === 'CLOSING' ? copy.closing : copy.registered;
  return <span className={'fl-row-state' + (session ? ' fl-state-' + session.status.toLowerCase() : '')}
    data-session-status={session?.status ?? (starting ? 'STARTING' : 'noRegisteredSession')}>
    <span className="fl-dot" aria-hidden="true" />{label}
  </span>;
}
function SessionSecondaryFacts({ session, language }: { session?: LauncherSessionPresentation; language: LauncherLanguage }) {
  if (!session) return null;
  const copy = launcherCopy(language);
  return <>
    {session.displayResolution === 'unknown' && <p className="production-session-secondary" data-session-resolution="unknown">{copy.resolutionUnknown}</p>}
    {session.status === 'CLOSING' && session.displayResolution === 'unresolved'
      && <p className="production-session-secondary" data-session-resolution="unresolved">{copy.boundDisplayUnresolved}</p>}
    {session.controlUnavailable && <p className="production-session-secondary" data-session-control="unavailable">{copy.controlUnavailable}</p>}
    {session.closeUncertain && <p className="production-session-secondary" data-session-close="uncertain">{copy.closeUncertain}</p>}
  </>;
}

function SessionAction({ action, displayId, language, createPending, openPending, onCreate, onOpen }: {
  action: LauncherDisplayAction; displayId: string; language: LauncherLanguage; createPending: boolean; openPending: boolean;
  onCreate: (displayId: string) => void; onOpen: (displayId: string, incarnation: string) => void;
}) {
  const copy = launcherCopy(language), opening = action.kind === 'Open';
  const pending = opening ? openPending : createPending;
  const prepare = action.enabled && !pending && !opening ? () => prepareProductWindow('session') : undefined;
  return <button type="button" className="fl-action-primary" data-session-action={action.kind}
    data-action-display-id={displayId} data-action-incarnation={action.session?.facts.incarnation ?? ''}
    disabled={!action.enabled || pending} aria-busy={pending}
    onPointerEnter={prepare} onFocus={prepare}
    onClick={() => { if (opening && action.session) onOpen(displayId, action.session.facts.incarnation); else if (!opening) onCreate(displayId); }}>
    <span>{opening ? copy.open : action.status === 'STARTING' ? copy.starting : copy.create}</span>
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 12h17m-6-6 6 6-6 6"/></svg>
  </button>;
}


function MonitorStudy({ display, language, onIdentify, identifyPending }: {
  display: LauncherDisplay; language: LauncherLanguage; onIdentify: () => void; identifyPending: boolean;
}) {
  const copy = launcherCopy(language);
  const name = displayName(display, language);
  const number = numberLabel(display.displayNumber);
  const rate = display.refreshRate;
  return <figure className="fl-plate">
    <WindowArt kind="display" source={display.displayNumber} aspect={display.pixelWidth / display.pixelHeight}/>
    <div className="fl-studio">
      <span className="fl-plate-ref"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" width="20" height="20"><rect x="2" y="4" width="20" height="14" rx="2"/><path d="M12 18v3M7 21h10"/></svg>{copy.display} {number}</span>
      <FieldworkIdentify data-identify-display data-identify-target={display.id}
        aria-label={copy.identify + ' ' + name} aria-busy={identifyPending} aria-disabled={identifyPending}
        onClick={() => { if (!identifyPending) onIdentify(); }}>
        {copy.identifyShort}
      </FieldworkIdentify>
    </div>
    <figcaption><div><strong className="fl-hardware-name">{name}</strong><small className="fl-spec">
      {display.pixelWidth} × {display.pixelHeight}{rate && rate.denominator > 0 ? ' · ' + Number((rate.numerator / rate.denominator).toFixed(2)) + ' Hz' : ''}
    </small></div><span className="fl-caption-state">{display.primary ? copy.primary : copy.secondary}</span></figcaption>
  </figure>;
}

function DisplayIndex({snapshot, catalog, selectedId, language, onSelect}: {
  snapshot: BootstrapFacts; catalog: LauncherDisplayCatalog; selectedId: string; language: LauncherLanguage;
  onSelect: (id: string) => void;
}) {
  const copy = launcherCopy(language);
  function onKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const directions = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'];
    if (!directions.includes(event.key)) return;
    event.preventDefault();
    const displays = catalog.displays;
    const step = ['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1;
    const next = (index + step + displays.length) % displays.length;
    onSelect(displays[next].id);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[data-display-id]')[next]?.focus();
  }
  return <section className="fl-index"><div className="fl-subhead"><h2>{copy.displayIndex}</h2><span>{numberLabel(catalog.displays.length)}</span></div>
    <div className="fl-display-list" role="group" aria-label={copy.choose}>
      {catalog.displays.map((d, index) => {
        const selected = d.id === selectedId;
        const action = launcherDisplayAction(snapshot, catalog, d.id);
        const project = action.session?.facts.project;
        return <button key={d.id} type="button" className="fl-display-row" data-display-id={d.id}
          aria-label={copy.select + ' ' + displayName(d, language) + (project ? ' · ' + project.name : '')} aria-pressed={selected}
          data-selected={selected} onClick={() => onSelect(d.id)} onKeyDown={event => onKey(event,index)}>
          <span className="fl-display-number">{numberLabel(d.displayNumber)}</span>
          <span className="fl-display-name"><strong>{displayName(d, language)}</strong><small>{d.primary ? copy.primary : copy.secondary} · {d.pixelWidth} × {d.pixelHeight}</small></span>
          <span className="fl-display-status">
            <RegistrationFact session={action.session} starting={action.status === 'STARTING'} language={language}/>
            {project && <span className="fl-row-project" title={project.name}>{project.name}</span>}
          </span>
        </button>;
      })}
    </div></section>;
}

function ProductionHeader({ language = 'en', onHide }: { language?: LauncherLanguage; onHide?: () => void }) {
  const text = (value: string) => translateSession(language, value);
  return <ProductTitleBar text={text}
    beforeDrag={<span className="fl-role">{launcherCopy(language).launcher}</span>}
    beforeCaption={productWindowContext() && <FrozenProductHide text={text} onHide={onHide} />} />;
}

function AtlasHeading({language}: {language: LauncherLanguage}) {
  const copy = launcherCopy(language);
  return <h1>{copy.displays}</h1>;
}

export function ProductionLauncherView({ snapshot, catalog, selectedId, onSelect, onRefresh, onIdentify = () => {},
  refreshing = false, refreshError = null, identifyPending = false, identifyFeedback = null, generation = '', onSettings, onHide, languageFeedback = null,
  onCreate = () => {}, onOpen = () => {}, createRequestDisplayIds = [], openRequestIncarnations = [], sessionActionFeedback = null }: {
  snapshot: BootstrapFacts; catalog: LauncherDisplayCatalog | null;
  selectedId: string | null; onSelect: (id: string) => void; onRefresh: () => void;
  refreshing?: boolean; refreshError?: string | null; generation?: string;
  onIdentify?: () => void; identifyPending?: boolean; identifyFeedback?: LauncherIdentifyFeedback | null;
  onSettings?: () => void; onHide?: () => void; languageFeedback?: LauncherLanguageFeedback | null;
  onCreate?: (displayId: string) => void; onOpen?: (displayId: string, incarnation: string) => void;
  createRequestDisplayIds?: string[]; openRequestIncarnations?: string[]; sessionActionFeedback?: LauncherSessionActionFeedback | null;
}) {
  const language = snapshot.language.effective;
  const copy = launcherCopy(language);
  const selected = catalog?.status === 'Success' ? catalog.displays.find(display => display.id === selectedId) : undefined;
  const sessions = [...launcherSessionPresentation(snapshot, catalog).values()];
  const selectedSession = selected ? sessions.find(session => session.facts.boundDisplayId === selected.id) : undefined;
  const selectedAction = selected ? launcherDisplayAction(snapshot, catalog, selected.id) : undefined;
  const project = selectedSession?.facts.project;
  const selectedFeedback = selected && sessionActionFeedback?.displayId === selected.id
    && (sessionActionFeedback.kind === 'Create' || sessionActionFeedback.incarnation === selectedSession?.facts.incarnation) ? sessionActionFeedback : null;
  const selectedReceipt = !selectedSession ? selectedAction?.operation : undefined;
  const actionMessage = launcherSessionActionMessage(selectedFeedback, language)
    ?? (selectedReceipt?.state === 'LaunchFailed' ? copy.createFailed : selectedReceipt?.state === 'ExitedBeforeRegistration' ? copy.createExited
      : selectedReceipt?.state === 'Uncertain' ? copy.createUncertain : null);
  const unresolvedSessions = sessions.filter(session => session.displayResolution !== 'resolved');
  // An old target's result never describes a newly selected Display.
  const identifyStatus = selected && identifyFeedback?.displayId === selected.id ? identifyFeedback.status : null;
  const identifyMessage = identifyPending ? copy.identifyPending
    : identifyStatus === 'Unresolved' ? copy.identifyUnresolved
    : identifyStatus === 'InvalidRequest' ? copy.identifyInvalid
    : identifyStatus === 'ApiFailure' ? copy.identifyFailure
    : identifyStatus === 'TransportFailure' ? copy.identifyTransport : null;
  const catalogMessage = catalog?.status === 'ApiFailure' ? copy.apiFailure
    : catalog?.status === 'IncompletePathMetadata' ? copy.metadataFailure
    : catalog?.status === 'DuplicateIdentity' ? copy.duplicateFailure : copy.catalogUnavailable;
  return <div className="production-launcher" data-bootstrap-state="ready" lang={launcherLocale(language)}
    data-language={language} data-committed-language={snapshot.language.committed ?? ''} data-language-revision={snapshot.language.revision}
    data-enumeration-status={catalog?.status ?? 'unavailable'} data-refresh-error={refreshError ? 'transport' : ''}
    data-refresh-state={refreshing ? 'pending' : refreshError || catalog?.status !== 'Success' ? 'failed' : 'idle'}
    data-identify-state={identifyPending ? 'pending' : 'idle'} data-identify-result={identifyStatus ?? ''}
    data-generation={generation} data-coordinator-epoch={snapshot.coordinatorEpoch} data-session-revision={snapshot.sessionRevision}
    data-selected-display-id={selected?.id ?? ''}>

    <ProductionHeader language={language} onHide={onHide} />
    <main className="launcher-main fl-atlas">
      <header className="fl-header"><div><AtlasHeading language={language}/><p>{refreshError ? copy.refreshIncomplete : catalog?.status === 'Success' ? copy.instruction : copy.enumerationFailed}</p></div>
        <div className="fl-header-actions launcher-global-actions" role="group" aria-label={copy.launcherActions}>
          <button className="fl-button fl-refresh" type="button" data-refresh-displays aria-label={copy.refresh} title={copy.refresh}
            aria-busy={refreshing} disabled={refreshing} onClick={onRefresh}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 10a8 8 0 1 0 0 5m0-11v6h-6"/></svg>
          </button>
          {onSettings && <button className="fl-button" type="button" data-settings-open title={copy.settings} onClick={onSettings} aria-label={copy.settings}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 6h9m4 0h5M3 12h2m4 0h12M3 18h12m4 0h2"/><circle cx="14" cy="6" r="2"/><circle cx="7" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>{copy.settings}
          </button>}
        </div></header>
      {selected && selectedAction && catalog ? <div className="fl-body">
        <MonitorStudy display={selected} language={language} onIdentify={onIdentify} identifyPending={identifyPending}/>
        <aside className="fl-controls">
          <DisplayIndex snapshot={snapshot} catalog={catalog} selectedId={selected.id} language={language} onSelect={onSelect}/>
          <section className="fl-workspace detail-context" key={selected.id} aria-labelledby="detail-title"
            data-session-incarnation={selectedSession?.facts.incarnation ?? ''} data-bound-display-id={selectedSession?.facts.boundDisplayId ?? ''}
            data-create-operation-id={selectedAction.operation?.operationId ?? ''} data-create-operation-state={selectedAction.operation?.state ?? ''}
            data-session-control-connected={selectedSession?.facts.controlConnected} data-session-close-result={selectedSession?.facts.closeOperation?.result ?? ''}>
            <div className="fl-subhead"><span>{copy.workspace}</span><span>{copy.display} {numberLabel(selected.displayNumber)}</span></div>
            <h2 id="detail-title" title={project?.name}>{project?.name ?? (selectedSession ?
              selectedSession.status === 'CLOSING' ? copy.closing : copy.registered :
              selectedAction.status === 'STARTING' ? copy.starting : copy.noWorkspace)}</h2>
            {project ? <p>{selectedSession?.status === 'CLOSING' ? copy.closing : copy.registered}
              {project.dirty && <span className="fl-unsaved">{translateSession(language, 'Unsaved changes')}</span>}
            </p> : (!selectedSession || selectedAction.enabled) && <p>{selectedSession ? copy.sessionRegistered :
              selectedAction.status === 'STARTING' ? copy.sendingCreate : selected.persistentOwnerCapable ? copy.sessionUnknown : copy.notOwnerCapable}</p>}
            <SessionSecondaryFacts session={selectedSession} language={language}/>
            <SessionAction action={selectedAction} displayId={selected.id} language={language}
              createPending={createRequestDisplayIds.includes(selected.id)} openPending={openRequestIncarnations.includes(selectedSession?.facts.incarnation ?? '')}
              onCreate={onCreate} onOpen={onOpen}/>
          </section>
        </aside>
      </div> : <section className="launcher-empty" aria-labelledby="empty-title" aria-busy={refreshing}>
        <h2 id="empty-title">{refreshError ? copy.refreshFailed : catalog?.status === 'Success' ? copy.noDisplays : copy.enumerateFailed}</h2>
        {(refreshError || catalog?.status !== 'Success') && <>
          <p className="production-enumeration-status" role="status">{refreshError ? copy.refreshInvalid : catalogMessage}</p>
          <button type="button" data-refresh-retry disabled={refreshing} onClick={onRefresh}>{copy.retry} <span aria-hidden="true">→</span></button>
        </>}
      </section>}
      {unresolvedSessions.length > 0 && <section className="production-unresolved-sessions" aria-label={copy.registeredSessions}>
        <h2>{copy.registeredSessions}</h2>
        {unresolvedSessions.map((session, index) => <div className="production-session-record" key={session.facts.incarnation}
          data-session-incarnation={session.facts.incarnation} data-bound-display-id={session.facts.boundDisplayId}
          data-session-control-connected={session.facts.controlConnected} data-session-close-result={session.facts.closeOperation?.result ?? ''}>
          <div className="production-session-record-heading">
            <span className="production-session-bound" title={session.facts.project?.name}>
              {session.facts.project?.name ?? (copy.workspace + (unresolvedSessions.length > 1 ? ' ' + (index + 1) : ''))}
            </span>
            <RegistrationFact session={session} language={language} /></div>
          <SessionSecondaryFacts session={session} language={language} />
          <SessionAction action={launcherDisplayAction(snapshot, catalog, session.facts.boundDisplayId)} displayId={session.facts.boundDisplayId}
            language={language} createPending={false} openPending={openRequestIncarnations.includes(session.facts.incarnation)} onCreate={onCreate} onOpen={onOpen} />
          {sessionActionFeedback?.kind === 'Open' && sessionActionFeedback.incarnation === session.facts.incarnation
            && <p className="production-session-secondary" role="status">{launcherSessionActionMessage(sessionActionFeedback, language)}</p>}
        </div>)}

      </section>}
      <p className="launcher-operation" role="status" aria-live="polite">{actionMessage ?? identifyMessage ?? (selected && createRequestDisplayIds.includes(selected.id) ? copy.sendingCreate
        : selectedSession && openRequestIncarnations.includes(selectedSession.facts.incarnation) ? copy.sendingOpen : refreshing ? copy.refreshing : null)}</p>
      {snapshot.language.readStatus === 'Failure' && <p className="production-language-warning" role="status">{copy.languageReadFailure}</p>}
      {snapshot.language.readStatus === 'Success' && snapshot.language.committed !== language && !languageFeedback
        && <p className="production-language-warning" role="status">{copy.translationFallback}</p>}
      {languageFeedback && <p className="production-language-warning" data-language-feedback role="status" aria-live="polite">{launcherLanguageFeedback(languageFeedback, language)}</p>}
    </main>
    <footer className="fl-footer"><span className="fl-dot fl-live" aria-hidden="true"/>{copy.launcher}<span>{catalog?.status === 'Success' ? catalog.displays.length + ' ' + copy.connected : copy.catalogUnavailable}</span></footer>
  </div>;
}

export function ProductionLauncherShell() {
  const parameters = new URLSearchParams(window.location.search);
  const generation = parameters.get('generation');
  // Native presentation hint for loading/errors only, superseded by bootstrap.
  const initialLanguage: LauncherLanguage = parameters.get('language') === 'zh_CN' ? 'zh_CN' : 'en';
  const copy = launcherCopy(initialLanguage);
  const [state, setState] = useState<ProductionLauncherState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<ProductionLauncherController | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const repairFocus = useRef<'refresh' | 'selected' | null>(null);
  useLayoutEffect(() => {
    const target = repairFocus.current;
    repairFocus.current = null;
    if (target) container.current?.querySelector<HTMLButtonElement>(target === 'refresh'
      ? '[data-refresh-displays]' : '[data-selected="true"]')?.focus({ preventScroll: true });
  }, [state]);
  useEffect(() => {
    let controller: ProductionLauncherController | undefined;
    let unsubscribe: (() => void) | undefined;
    setState(null);
    setError(null);
    try {
      controller = new ProductionLauncherController(new ProductionLauncherFacade(window.chrome?.webview, generation));
      controllerRef.current = controller;
      let previousCatalog: LauncherDisplayCatalog | null = null;
      unsubscribe = controller.subscribe(next => {
        const active = document.activeElement;
        const card = active instanceof HTMLElement && container.current?.contains(active)
          ? active.closest<HTMLElement>('[data-display-id]') : null;
        if (card && next.catalog !== previousCatalog) {
          repairFocus.current = next.catalog?.displays.some(display => display.id === card.dataset.displayId) ? 'selected' : 'refresh';
        }
        previousCatalog = next.catalog;
        setState(next);
      });
      void controller.bootstrap();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'The native Launcher bootstrap failed.'); }
    return () => { unsubscribe?.(); controller?.dispose(); controllerRef.current = null; };
  }, [generation]);

  const failure = error ?? state?.bootstrapError;
  const onHide = useLauncherHide(Boolean(state?.bootstrap) && !state?.settingsOpen, generation);
  useProductPresentation(state?.bootstrap ? 'ready' : failure ? 'failed' : 'loading');
  if (state?.bootstrap) return <div ref={container} className="production-launcher-root"><ProductionLauncherView snapshot={state.bootstrap} catalog={state.catalog}
    selectedId={state.selectedDisplayId} onSelect={id => controllerRef.current?.select(id)} onRefresh={() => { void controllerRef.current?.refresh(); }}
    onIdentify={() => { void controllerRef.current?.identifySelected(); }} identifyPending={state.identifyPending} identifyFeedback={state.identifyFeedback}
    refreshing={state.refreshPending} refreshError={state.refreshError} generation={generation ?? ''}
    onSettings={() => controllerRef.current?.openSettings()} onHide={onHide} languageFeedback={state.languageFeedback}
    onCreate={id => { void controllerRef.current?.createSession(id); }} onOpen={(id, incarnation) => { void controllerRef.current?.openSession(id, incarnation); }}
    createRequestDisplayIds={state.createRequestDisplayIds} openRequestIncarnations={state.openRequestIncarnations} sessionActionFeedback={state.sessionActionFeedback} />
    {state.settingsOpen && <ProductionLauncherSettings language={state.bootstrap.language} draft={state.draftLanguage}
      pending={state.languagePending} feedback={state.settingsFeedback} onDraft={draft => controllerRef.current?.draftLanguage(draft)}
      onCancel={() => controllerRef.current?.cancelSettings()} onCommit={close => { void controllerRef.current?.commitLanguage(close); }} />}
    </div>;
  return <div className="production-launcher" data-bootstrap-state={failure ? 'failed' : 'loading'} data-generation={generation ?? ''} lang={launcherLocale(initialLanguage)}>
    <ProductionHeader language={initialLanguage} /><main className="launcher-main fl-atlas"><header className="fl-header"><AtlasHeading language={initialLanguage}/></header>
      {failure ? <section className="launcher-empty production-bootstrap-error" role="alert"><h2>{copy.bootstrapFailure}</h2><p>{copy.bootstrapExplanation}</p>
        {controllerRef.current && <button type="button" data-bootstrap-retry disabled={state?.bootstrapPending}
          onClick={() => { void controllerRef.current?.bootstrap(); }}>{copy.retry} <span aria-hidden="true">→</span></button>}</section>
        : <section className="launcher-empty" aria-busy="true"><h2>{copy.connecting}</h2></section>}
    </main>
  </div>;
}

export function LauncherEntryFailure() {
  const language: LauncherLanguage = new URLSearchParams(window.location.search).get('language') === 'zh_CN' ? 'zh_CN' : 'en';
  const copy = launcherCopy(language);
  return <div className="production-launcher" data-bootstrap-state="failed" lang={launcherLocale(language)}><ProductionHeader language={language} />
    <main className="launcher-main fl-atlas"><section className="launcher-empty production-bootstrap-error" role="alert">
      <h2>{copy.hostRequired}</h2><p>{copy.hostExplanation}</p>
    </section></main>
  </div>;
}
