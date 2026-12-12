param(
    [Parameter(Mandatory)][int]$SessionPid,
    [Parameter(Mandatory)][string]$ExpectedExe,
    [int]$ExpectedCount = -1
)
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path -LiteralPath $ExpectedExe).Path
$process = Get-Process -Id $SessionPid
if (!$process.Path -or $process.Path -ine $exe -or (Split-Path -Leaf $exe) -ine 'DSEF.exe') {
    throw 'Process does not match the exact owned Player build.'
}

Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class DseOwnedDesktopObservation {
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect {
        public int Left, Top, Right, Bottom;
    }

    public sealed class WindowFacts {
        public long hwnd, parent, style, exStyle;
        public uint pid;
        public string @class;
        public bool visible;
        public int[] rect;
    }

    public sealed class Observation {
        public WindowFacts progman, shell, main;
        public WindowFacts[] directShellChildren, ownedDesktopTargets;
    }

    private delegate bool EnumCallback(IntPtr hwnd, IntPtr param);

    [DllImport("user32.dll")]
    private static extern IntPtr GetShellWindow();
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    private static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll")]
    private static extern IntPtr GetParent(IntPtr hwnd);
    [DllImport("user32.dll")]
    private static extern IntPtr GetWindow(IntPtr hwnd, uint which);
    [DllImport("user32.dll")]
    private static extern bool EnumChildWindows(IntPtr parent, EnumCallback callback, IntPtr data);
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hwnd, StringBuilder text, int length);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr hwnd, out Rect rectangle);
    [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")]
    private static extern IntPtr GetWindowLongPtr(IntPtr hwnd, int index);
    [DllImport("user32.dll")]
    private static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);

    private static string ClassName(IntPtr hwnd) {
        var text = new StringBuilder(128);
        return GetClassName(hwnd, text, text.Capacity) > 0 ? text.ToString() : "";
    }

    private static WindowFacts Facts(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return null;
        uint pid;
        GetWindowThreadProcessId(hwnd, out pid);
        Rect r;
        int[] rect = GetWindowRect(hwnd, out r) ? new int[]{r.Left,r.Top,r.Right,r.Bottom} : null;
        return new WindowFacts {
            hwnd=hwnd.ToInt64(), parent=GetParent(hwnd).ToInt64(), pid=pid, @class=ClassName(hwnd),
            style=GetWindowLongPtr(hwnd,-16).ToInt64(), exStyle=GetWindowLongPtr(hwnd,-20).ToInt64(),
            visible=IsWindowVisible(hwnd), rect=rect
        };
    }

    public static Observation Capture(uint owner, IntPtr main) {
        IntPtr previous = SetThreadDpiAwarenessContext(new IntPtr(-4));
        try {
            var root = GetShellWindow();
            var children = new List<WindowFacts>();
            var targets = new List<WindowFacts>();
            if (root != IntPtr.Zero) {
                uint remaining=2048;
                for (var child=GetWindow(root,5); child!=IntPtr.Zero && remaining>0; child=GetWindow(child,2),--remaining) {
                    var cls=ClassName(child);
                    if (cls=="SHELLDLL_DefView" || cls=="WorkerW")
                        children.Add(Facts(child));
                }
                EnumChildWindows(root, (hwnd,data)=>{
                    uint pid;
                    GetWindowThreadProcessId(hwnd, out pid);
                    if (pid==owner && ClassName(hwnd).StartsWith("DSEFDesktopPresentation_",StringComparison.Ordinal))
                        targets.Add(Facts(hwnd));
                    return targets.Count<16;
                }, IntPtr.Zero);
            }
            return new Observation {
                progman=Facts(FindWindow("Progman",null)), shell=Facts(root), main=Facts(main),
                directShellChildren=children.ToArray(), ownedDesktopTargets=targets.ToArray()
            };
        } finally {
            if (previous!=IntPtr.Zero) SetThreadDpiAwarenessContext(previous);
        }
    }
}
"@
$observed = [DseOwnedDesktopObservation]::Capture([uint32]$SessionPid, $process.MainWindowHandle)
if (!$observed.main -or $observed.main.pid -ne $SessionPid) { throw 'Owned Player Main HWND is unavailable.' }
$result = [pscustomobject]@{
    utc = [DateTime]::UtcNow.ToString('o')
    pid = $SessionPid
    exe = $exe
    main = $observed.main
    shell = $observed.shell
    progman = $observed.progman
    shellChildren = $observed.directShellChildren
    targetCount = $observed.ownedDesktopTargets.Length
    targets = $observed.ownedDesktopTargets
    passed = $ExpectedCount -lt 0 -or $observed.ownedDesktopTargets.Length -eq $ExpectedCount
}
$result | ConvertTo-Json -Depth 8
if (!$result.passed) { exit 1 }

