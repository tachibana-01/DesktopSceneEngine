param(
    [Parameter(Mandatory)][uint32]$PlayerPid,
    [Parameter(Mandatory)][string]$Project,
    [Parameter(Mandatory)][string]$OwnedRoot,
    [Parameter(Mandatory)][string]$ExpectedExe,
    [switch]$SaveAs,
    [switch]$Cancel
)
$ErrorActionPreference='Stop'
$candidate=(Resolve-Path -LiteralPath $ExpectedExe).Path
$player=Get-Process -Id $PlayerPid
if ($player.Path -ne $candidate) { throw 'Picker target is not the exact owned build' }
$parent=(Resolve-Path -LiteralPath $OwnedRoot).Path
$document=[IO.Path]::GetFullPath($Project)
if ($SaveAs -and (Test-Path -LiteralPath $document)) { throw 'Save As check needs a new filename' }
if (!$SaveAs -and !(Test-Path -LiteralPath $document)) { throw 'Open check needs an existing project' }
$titlePattern=if ($SaveAs) {'项目另存为|另存项目|另存为|Save Project As'} else {'打开项目|Open Project'}
if ([IO.Path]::GetDirectoryName($document) -ne $parent -or [IO.Path]::GetExtension($document) -ne '.json') { throw 'Picker only accepts the named owned project' }
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$desktop=[System.Windows.Automation.AutomationElement]::RootElement
$all=[System.Windows.Automation.TreeScope]::Descendants
function Prop($key,$value) { return [System.Windows.Automation.PropertyCondition]::new($key,$value) }
$byPid=Prop ([System.Windows.Automation.AutomationElement]::ProcessIdProperty) ([int]$PlayerPid)
$dlgClass=Prop ([System.Windows.Automation.AutomationElement]::ClassNameProperty) '#32770'
$ownedDialog=[System.Windows.Automation.AndCondition]::new($byPid,$dlgClass)
$deadline=[DateTime]::UtcNow.AddSeconds(9)
do {
    $dialogs=@($desktop.FindAll($all,$ownedDialog)|Where-Object {$_.Current.Name -match $titlePattern})
    if ($dialogs.Count -ne 1) { Start-Sleep -Milliseconds 100 }
} while ($dialogs.Count -ne 1 -and [DateTime]::UtcNow -lt $deadline)
if ($dialogs.Count -ne 1) { throw 'Expected one exact owned native Open Project dialog' }
$dialog=[System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$dialogs[0].Current.NativeWindowHandle)
$dialogTitle=$dialog.Current.Name
$dialogHwnd=[IntPtr]$dialog.Current.NativeWindowHandle
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class GainSeekPicker {
    [DllImport("user32.dll", SetLastError=true)]
    public static extern IntPtr SendMessageTimeoutW(IntPtr hwnd, uint msg, UIntPtr wParam, IntPtr lParam, uint flags, uint timeout, out UIntPtr result);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern IntPtr SendText(IntPtr hwnd, uint msg, UIntPtr wParam, string text, uint flags, uint timeout, out UIntPtr result);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", CharSet=CharSet.Unicode, SetLastError=true)]
    public static extern IntPtr ReadText(IntPtr hwnd, uint msg, UIntPtr wParam, StringBuilder text, uint flags, uint timeout, out UIntPtr result);
}
'@
$result=[UIntPtr]::Zero
if ($Cancel) {
    if ([GainSeekPicker]::SendMessageTimeoutW($dialogHwnd,0x10,[UIntPtr]::Zero,[IntPtr]::Zero,2,1500,[ref]$result) -eq [IntPtr]::Zero) {
        throw 'The identified owned Open Project dialog did not respond to cancel'
    }
    return
}
$children=$dialog.FindAll($all,[System.Windows.Automation.Condition]::TrueCondition)
$filenameId=if ($SaveAs) {'1001'} else {'1148'}
$edits=@($children|Where-Object {$_.Current.AutomationId -eq $filenameId -and $_.Current.ClassName -eq 'Edit'})
$buttons=@($children|Where-Object {$_.Current.AutomationId -eq '1' -and $_.Current.ClassName -eq 'Button'})
if ($edits.Count -ne 1 -or $buttons.Count -ne 1 -or !$edits[0].Current.IsEnabled) { throw "Native filename and Open not uniquely identified: edit $($edits.Count), button $($buttons.Count)" }
$edit=$edits[0]; $button=$buttons[0]
if ($edit.Current.ProcessId -ne $PlayerPid -or !$edit.Current.NativeWindowHandle) { throw 'Native filename is outside the owned picker' }
$editHwnd=[IntPtr]$edit.Current.NativeWindowHandle
if ([GainSeekPicker]::SendText($editHwnd,0xC,[UIntPtr]::Zero,$document,2,1500,[ref]$result) -eq [IntPtr]::Zero) {
    throw 'The identified filename edit did not accept WM_SETTEXT'
}
$currentText=[Text.StringBuilder]::new($document.Length + 32)
if ([GainSeekPicker]::ReadText($editHwnd,0xD,[UIntPtr]::new($currentText.Capacity),$currentText,2,1500,[ref]$result) -eq [IntPtr]::Zero -or $currentText.ToString() -ne $document) {
    throw 'Native filename did not hold the exact project path'
}
if (!$button.Current.IsEnabled) { throw 'The exact native Open button stayed disabled after setting the filename' }
if ($button.Current.ProcessId -ne $PlayerPid -or !$button.Current.NativeWindowHandle) { throw 'Native Open is outside the owned picker' }
if ([GainSeekPicker]::SendMessageTimeoutW([IntPtr]$button.Current.NativeWindowHandle,0xF5,[UIntPtr]::Zero,[IntPtr]::Zero,2,1500,[ref]$result) -eq [IntPtr]::Zero) {
    throw 'The identified native Open button did not respond'
}
[pscustomobject]@{pid=$PlayerPid;dialog=$dialogTitle;loaded=$document}|ConvertTo-Json
