# DSEF

Double-click **build/bin/Release/DSEF.exe** to open the Launcher. Keep its adjacent DLLs, Qt plug-ins, translations and `launcher` folder together. This build uses Windows x64, the Microsoft Visual C++ x64 runtime and the Microsoft Edge WebView2 Runtime.

## Using the windows

- Select a physical display in the Launcher. **Start workspace** creates its editing session. **Return to Main** brings the same session forward.
- In Main, open the **File** menu to create, open or save a project. Choose a playlist to see its filmstrip. Use Left and Right to browse focused frames, or Home and End to reach either end. Double-click a frame to play it on the scene monitor. The current edit selection and playing item are independent.
- Open **Media Properties** for the selected frame. It opens over Preview. Drag the title to move it or drag its lower-right corner to resize it. The panel names its editing target and keeps unapplied values when you change language. Select the Source field to copy the full path.
- Use **Music** in Main to open the selected playlist’s separate music window. Playlist and item background music have independent queues, playback modes and gains. The source monitor shows session Output Mute. Both queue and track faders keep their authored values. Closing Music dismisses that editor.
- **Deploy** puts the session’s output on its bound Windows desktop. **Undeploy** removes it. Launcher and Main support Hide to tray. The tray and Launcher can restore existing windows.

DSEF reads and writes the production DesktopSceneEngine project format, including its existing display ownership and media-path rules. Opening an existing project and using Save updates that file. Use Save As to keep a separate working copy.

## Rebuilding on this computer

From PowerShell in this folder, run:

```powershell
.\Build-DSEF.ps1
.\build\bin\Release\DSEF.exe
```

The script builds the React/TypeScript interface, compiles the C++ application, and places the Windows runtime files next to the executable. The prepared tree contains the native dependencies, WebView2 SDK and frontend packages. The build uses CMake, Visual Studio 2022 x64 C++ tools, the Windows 10.0.26100 SDK, Node/npm, Qt 6.10.1 and vcpkg. Pass `-QtRoot` and `-VcpkgRoot` to the script if those local installations move.

## Source layout

- `Engine` contains rendering, playback, audio execution and Windows desktop presentation.
- `Player` owns documents, sessions, display binding, window and tray lifecycles, native resources, and the WebView2 bridges.
- `Presentation/Frontend/src` contains the three production Fieldwork surfaces. They render native state and submit commands to the existing owners.
- `fieldwork` contains the approved design reference. The executable loads its packaged production UI from its own `launcher` folder.

DSEF has separate per-user preferences, WebView2 profiles, instance admission and activation endpoints. Its media cache is local to its application directory.

## First-port checks and limits

Live checks used a disposable project with video, a still image and three WAV files. The Launcher identified an attached monitor and restored a hidden window. Main created a separate project with Save As, handled Cancel and Discard on dirty close, opened and saved the media project, edited one frame while another remained on air, sought within paused video, applied output mute and gain, changed a View setting, and created and removed a Windows desktop presentation target at the monitor’s physical bounds. Music changed current tracks, applied gains for both scopes and imported, reordered and removed a WAV through the native picker. These checks used the same bridges and application owners as ordinary interaction.

Still thumbnails follow the Engine’s Windows Imaging Component decoder. Video cards extract a poster from the source with the bundled video decoder as they approach the visible filmstrip. A media icon identifies items for which a poster is unavailable. Posters honor rotation and pixel aspect metadata. Preview uses the coded frame and the project’s framing settings, so rotated or anamorphic footage can appear differently there.

The Launcher identifies workspaces by display. Showing a project title there remains a possible future improvement.
