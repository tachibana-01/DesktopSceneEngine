#include "BgmPeerWindow.h"
#include <QCloseEvent>
#include <QPointer>
#include <QTimer>
#include <QtCore/qt_windows.h>
#include <stdexcept>
#include <utility>

namespace DesktopSceneEngine::Player
{
BgmPeerWindow::BgmPeerWindow(QUuid session, WebViewSessionHost* environmentOwner,
    WebViewSessionHost::BgmPresentation presentation, WebViewSessionHost::RuntimePresentation runtime,
    std::function<void()> retired, WebViewSessionHost::ControlSubmit control,
    std::function<bool()> closeBlocked)
    : ProductWindowHost(ProductWindowRole::BackgroundMusic),
      session_(std::move(session)), presentation_(std::move(presentation)),
      runtime_(std::move(runtime)), control_(std::move(control)), retired_(std::move(retired)),
      closeBlocked_(std::move(closeBlocked))
{
    setAttribute(Qt::WA_DeleteOnClose);
    setWindowModality(Qt::NonModal);
    resize(840, 760);
    setMinimumSize(720, 500);
    presentation_.close = [this] { QTimer::singleShot(0, this, [this] { close(); }); };
    createHost(environmentOwner);
}
BgmPeerWindow::~BgmPeerWindow() { retire(); }

bool BgmPeerWindow::showForFirstPresentation()
{
    const QPointer<BgmPeerWindow> current{this};
    const auto withdraw = [&] {
        // Drop the permit and Host even if native window creation failed.
        // Later WebView failures still use the visible product surface.
        if (current)
        {
            qWarning("[BgmPeer] initial native presentation could not be revealed");
            current->hide();
            if (current) current->retire();
            if (current) current->deleteLater();
        }
        return false;
    };
    if (!winId()) return withdraw();
    show();
    return current && current->retired_ && current->isVisible() ? true : withdraw();
}

void BgmPeerWindow::createHost(WebViewSessionHost* environmentOwner)
{
    // Native creation delivers WinIdChange before WebView startup. A failed
    // frame retains the visible product failure and ordinary X.
    (void)winId();
    if (productFrameFailed())
    {
        qWarning("[BgmPeer] native product frame unavailable");
        return;
    }
    host_ = std::make_unique<WebViewSessionHost>(session_, productViewport(), presentation_, runtime_, control_, environmentOwner);
    setProductContent(host_.get());
    setFocusProxy(host_.get());
    host_->setProductPresentationObserver(
        [guard = QPointer<BgmPeerWindow>{this}, host = QPointer<WebViewSessionHost>{host_.get()}, firstReady = true]
        (ProductPresentationStage stage, const QString& detail) mutable {
            if (!guard || !host || guard->host_.get() != host.data()
                || (guard->productFrameFailed() && stage != ProductPresentationStage::Retired))
                return;
            guard->setProductPresentationStage(stage, detail);
            if (stage != ProductPresentationStage::Ready || !guard->isProductPresentationAvailable()
                || !std::exchange(firstReady, false))
                return;
            // Bootstrap can finish after the native peer has received focus.
            QTimer::singleShot(0, host.data(), [guard, host] {
                if (guard && host && guard->host_.get() == host.data() && guard->isProductPresentationAvailable())
                    host->reconcileForegroundKeyboardFocus(guard->effectiveWinId());
            });
        });
}
void BgmPeerWindow::retire()
{
    if (host_) host_->closeHost();
    if (auto callback = std::move(retired_)) callback();
}
void BgmPeerWindow::closeEvent(QCloseEvent* event)
{
    if (closeBlocked_ && closeBlocked_())
    {
        closeAfterModal_ = true;
        event->ignore();
        return;
    }
    retire();
    ProductWindowHost::closeEvent(event);
}
void BgmPeerWindow::resumeModalClose()
{
    if (std::exchange(closeAfterModal_, false))
        QTimer::singleShot(0, this, [this] { close(); });
}
void BgmPeerWindow::publish()
{
    if (!retired_) return;
    // The Host owns truthful unavailable presentation on provider failure.
    if (host_)
    {
        host_->publishAudioEffects();
        host_->publishBgmEditorState();
        host_->publishBgmRuntimeState();
    }
    try
    {
        const auto header = presentation_.header();
        const auto prefix = header.value("language") == QJsonValue{"zh_CN"} ? QStringLiteral("背景音乐") : QStringLiteral("Background Music");
        setWindowTitle(prefix + QStringLiteral(" — ") + header.value("playlistAlias").toString() + QStringLiteral(" — DSEF"));
    }
    catch (const std::exception&) { setWindowTitle(QStringLiteral("Background Music — DSEF")); }
}
}
