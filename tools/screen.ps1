<#
  screen.ps1 — minimal UI Automation driver (Windows).
  A cheap "sense + hand" for the agent: find real controls by name, click them
  by exact coordinate, read window text. No pixels, no model calls.

  Verbs:
    windows                       list top-level windows (lv 0)
    tree   <app> [-Limit n]       named interactive controls + click points
    find   <app> <name>           locate one control
    click  <app> <name> [-DryRun] move cursor there and click
    read   <app>                  extract all visible text (TextPattern)
    type   <text>                 send text to the focused window
    key    <combo>                send a key combo, e.g. "^c" or "{ENTER}"

  <app>  matches process name or window title (substring, case-insensitive).
#>
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet('windows', 'tree', 'find', 'click', 'focus', 'nav', 'tb', 'at', 'read', 'type', 'key')]
  [string]$Verb,

  [Parameter(Position = 1)][string]$Arg1,
  [Parameter(Position = 2)][string]$Arg2,

  [switch]$DryRun,
  [int]$Limit = 40
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, WindowsBase

if (-not ('ScreenNative' -as [type])) {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public class ScreenNative {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, uint d, IntPtr e);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint ga);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int idx);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  public const uint LEFTDOWN = 0x0002, LEFTUP = 0x0004;
  const uint SWP_NOSIZE = 0x0001, SWP_NOMOVE = 0x0002, SWP_NOACTIVATE = 0x0010;

  // Focus and z-order are different things. A background process usually cannot
  // take focus (SetForegroundWindow is refused), but it CAN raise a window to the
  // top of the z-order. For clicking a control that is all we need.
  public static bool IsTopMost(IntPtr h) {
    return (GetWindowLong(h, -20) & 0x00000008) != 0;   // GWL_EXSTYLE & WS_EX_TOPMOST
  }

  // The click guard that actually matters: does this pixel belong to the window
  // I intend to hit? Catches a stale coordinate, a moved window, a window that
  // refused to come to the front, and anything else covering the target.
  public static bool PointBelongsTo(IntPtr targetRoot, int x, int y) {
    POINT p; p.X = x; p.Y = y;
    IntPtr h = WindowFromPoint(p);
    if (h == IntPtr.Zero) return false;
    return h == targetRoot || GetAncestor(h, 2) == targetRoot;
  }

  public static bool RaiseToTop(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    BringWindowToTop(h);
    return SetWindowPos(h, IntPtr.Zero, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
  }

  // SetForegroundWindow is rate-limited/refused for background callers: it only
  // blinks the taskbar and returns false. Attaching to the foreground thread's
  // input queue lifts that restriction. Verify, never assume.
  public static bool ForceForeground(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);          // SW_RESTORE
    if (GetForegroundWindow() == h) return true;

    // A synthetic ALT tap grants this process the right to change the foreground
    // window for one call. Without it SetForegroundWindow is silently refused.
    keybd_event(0x12, 0, 0, UIntPtr.Zero);      // VK_MENU down
    keybd_event(0x12, 0, 2, UIntPtr.Zero);      // VK_MENU up

    uint fgPid;
    uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), out fgPid);
    uint myThread = GetCurrentThreadId();
    bool attached = false;
    if (fgThread != 0 && fgThread != myThread) attached = AttachThreadInput(fgThread, myThread, true);
    SetForegroundWindow(h);
    if (attached) AttachThreadInput(fgThread, myThread, false);
    return GetForegroundWindow() == h;
  }
}
"@
}

function Get-TargetWindow([string]$pattern) {
  if (-not $pattern) { throw "need an <app> (process name or window title)" }
  $hits = Get-Process |
    Where-Object { $_.MainWindowHandle -ne 0 -and (
        $_.ProcessName -like "*$pattern*" -or $_.MainWindowTitle -like "*$pattern*") }
  if (-not $hits) { throw "no window matching '$pattern'" }
  if ($hits.Count -gt 1) {
    $names = ($hits | ForEach-Object { "$($_.ProcessName)|$($_.MainWindowTitle)" }) -join '; '
    throw "ambiguous '$pattern' -> $names"
  }
  return $hits
}

function Get-WindowState([IntPtr]$h) {
  if ([ScreenNative]::IsIconic($h)) { return 'min' }
  if ([ScreenNative]::IsZoomed($h)) { return 'max' }
  return 'win'
}

function Get-Controls($el, [int]$limit) {
  $all = $el.FindAll(
    [System.Windows.Automation.TreeScope]::Descendants,
    [System.Windows.Automation.Condition]::TrueCondition)
  $out = foreach ($e in $all) {
    $c = $e.Current
    $r = $c.BoundingRectangle
    if ($c.Name -and $r.Width -gt 1 -and $r.Height -gt 1 -and -not $c.IsOffscreen) {
      [pscustomobject]@{
        Type  = $c.ControlType.ProgrammaticName -replace 'ControlType\.', ''
        Name  = ($c.Name -replace '\s+', ' ').Trim()
        X     = [int]($r.X + $r.Width / 2)
        Y     = [int]($r.Y + $r.Height / 2)
        Element = $e
      }
    }
  }
  return @($out | Select-Object -First $limit)
}

function Find-Control($el, [string]$name) {
  $controls = Get-Controls $el 5000
  $exact = $controls | Where-Object { $_.Name -ieq $name }
  if ($exact) { return @($exact)[0] }
  $partial = $controls | Where-Object { $_.Name -like "*$name*" }
  if ($partial) { return @($partial)[0] }
  throw "control '$name' not found in that window"
}

function Get-NavItems($el) {
  $all = $el.FindAll(
    [System.Windows.Automation.TreeScope]::Descendants,
    [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($e in $all) {
    $c = $e.Current
    $r = $c.BoundingRectangle
    if ($c.ControlType -eq [System.Windows.Automation.ControlType]::TreeItem -and
        $r.Width -gt 1 -and $r.Height -gt 1 -and -not $c.IsOffscreen -and $c.Name) {
      [pscustomobject]@{
        Type = 'TreeItem'
        Name = $c.Name.Trim()
        X    = [int]($r.X + $r.Width / 2)
        Y    = [int]($r.Y + $r.Height / 2)
        Element = $e
      }
    }
  }
}

function Get-TaskbarButtons {
  Add-Type -Namespace TBN -Name Win -MemberDefinition '[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string n);'
  $h = [TBN.Win]::FindWindow("Shell_TrayWnd", $null)
  if ($h -eq [IntPtr]::Zero) { throw "taskbar not found" }
  $bar = [System.Windows.Automation.AutomationElement]::FromHandle($h)
  $all = $bar.FindAll([System.Windows.Automation.TreeScope]::Descendants,
    [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($e in $all) {
    $c = $e.Current
    $r = $c.BoundingRectangle
    if ($c.ControlType -eq [System.Windows.Automation.ControlType]::Button -and
        $c.Name -and $r.Width -gt 5 -and $r.Height -gt 5) {
      [pscustomobject]@{
        Type = 'Button'
        Name = $c.Name.Trim()
        X    = [int]($r.X + $r.Width / 2)
        Y    = [int]($r.Y + $r.Height / 2)
        Element = $e
      }
    }
  }
}

function Invoke-PhysicalClick([int]$x, [int]$y) {
  $before = New-Object ScreenNative+POINT
  [void][ScreenNative]::GetCursorPos([ref]$before)
  [void][ScreenNative]::SetCursorPos($x, $y)
  Start-Sleep -Milliseconds 120
  [ScreenNative]::mouse_event([ScreenNative]::LEFTDOWN, 0, 0, 0, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 60
  [ScreenNative]::mouse_event([ScreenNative]::LEFTUP, 0, 0, 0, [IntPtr]::Zero)
  return "cursor $($before.X),$($before.Y) -> $x,$y"
}

switch ($Verb) {

  'windows' {
    $rows = foreach ($p in (Get-Process | Where-Object { $_.MainWindowTitle })) {
      [pscustomobject]@{
        State = (Get-WindowState $p.MainWindowHandle)
        Top   = if ([ScreenNative]::IsTopMost($p.MainWindowHandle)) { 'topmost' } else { '' }
        App   = $p.ProcessName
        Title = $p.MainWindowTitle
      }
    }
    $rows | Format-Table -AutoSize
  }

  'tree' {
    $p = Get-TargetWindow $Arg1
    $el = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
    Write-Host "$($p.ProcessName) | $($p.MainWindowTitle)" -ForegroundColor DarkGray
    Get-Controls $el $Limit |
      Select-Object Type, Name, X, Y |
      Format-Table -AutoSize
  }

  'find' {
    $p = Get-TargetWindow $Arg1
    $el = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
    $c = Find-Control $el $Arg2
    [pscustomobject]@{ Type = $c.Type; Name = $c.Name; X = $c.X; Y = $c.Y } | Format-List
  }

  'focus' {
    $p = Get-TargetWindow $Arg1
    $ok = [ScreenNative]::ForceForeground($p.MainWindowHandle)
    Write-Host "$($p.ProcessName): focused=$ok state=$(Get-WindowState $p.MainWindowHandle)"
  }

  'click' {
    $p = Get-TargetWindow $Arg1
    $el = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
    $c = Find-Control $el $Arg2
    Write-Host "target: [$($c.Type)] '$($c.Name)' at $($c.X),$($c.Y)" -ForegroundColor Cyan
    if ($DryRun) { Write-Host "dry run - nothing clicked" -ForegroundColor Yellow; break }

    $focused = [ScreenNative]::ForceForeground($p.MainWindowHandle)
    if (-not $focused) {
      [void][ScreenNative]::RaiseToTop($p.MainWindowHandle)
      Start-Sleep -Milliseconds 250
      Write-Host "note: focus refused by Windows, raised to top instead" -ForegroundColor Yellow
    }
    Start-Sleep -Milliseconds 200

    # Pre-flight: prove the pixel belongs to the window we intend to click.
    if (-not [ScreenNative]::PointBelongsTo($p.MainWindowHandle, $c.X, $c.Y)) {
      $who = & {
        $q = New-Object ScreenNative+POINT
        $q.X = $c.X; $q.Y = $c.Y
        $w = [ScreenNative]::GetAncestor([ScreenNative]::WindowFromPoint($q), 2)
        [uint32]$wp = 0
        [void][ScreenNative]::GetWindowThreadProcessId($w, [ref]$wp)
        (Get-Process -Id $wp -ErrorAction SilentlyContinue).ProcessName
      }
      throw "ABORT: $($c.X),$($c.Y) belongs to '$who', not '$($p.ProcessName)' - refusing to click blind"
    }
    Write-Host "preflight ok: pixel belongs to $($p.ProcessName)" -ForegroundColor DarkGray

    $moved = Invoke-PhysicalClick $c.X $c.Y
    Start-Sleep -Milliseconds 500
    $now = Get-WindowState $p.MainWindowHandle
    Write-Host "$moved"
    Write-Host "$($p.ProcessName) state now: $now" -ForegroundColor Green
  }

  'nav' {
    $names = @($Arg2 -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    if (-not $names) { throw "need a comma separated path, e.g. nav explorer 'Desktop,Gowtham,h'" }
    foreach ($n in $names) {
      $p = Get-TargetWindow $Arg1
      $el = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
      $items = @(Get-NavItems $el)
      $hit = $items | Where-Object { $_.Name -ieq $n } | Select-Object -First 1
      if (-not $hit) {
        $avail = ($items | ForEach-Object { $_.Name } | Select-Object -Unique) -join ' | '
        throw "nav item '$n' not found. available: $avail"
      }
      Write-Host "-> '$($hit.Name)' at $($hit.X),$($hit.Y)" -ForegroundColor Cyan
      if ($DryRun) { continue }

      if (-not [ScreenNative]::ForceForeground($p.MainWindowHandle)) {
        [void][ScreenNative]::RaiseToTop($p.MainWindowHandle)
        Start-Sleep -Milliseconds 250
      }
      Start-Sleep -Milliseconds 150

      $under = [System.Windows.Automation.AutomationElement]::FromPoint(
        (New-Object System.Windows.Point($hit.X, $hit.Y)))
      if (-not $under) { throw "nothing at $($hit.X),$($hit.Y)" }
      $underName = ($under.Current.Name -replace '\s+', ' ').Trim()
      if ($underName -ne $hit.Name) {
        throw "ABORT: under the cursor is '$underName', not '$($hit.Name)'"
      }

      [void](Invoke-PhysicalClick $hit.X $hit.Y)
      Start-Sleep -Milliseconds 600
      $live = Get-Process -Id $p.Id -ErrorAction SilentlyContinue
      if ($live) { Write-Host "   now showing: $($live.MainWindowTitle)" -ForegroundColor Green }
    }
  }

  'tb' {
    $buttons = @(Get-TaskbarButtons)
    if (-not $Arg1) {
      $buttons | Select-Object Name, X, Y | Format-Table -AutoSize
      break
    }
    $hit = $buttons | Where-Object { $_.Name -like "*$($Arg1)*" } | Select-Object -First 1
    if (-not $hit) {
      $avail = ($buttons | ForEach-Object { $_.Name }) -join ' | '
      throw "no taskbar button matching '$($Arg1)'. available: $avail"
    }
    Write-Host "taskbar: '$($hit.Name)' at $($hit.X),$($hit.Y)" -ForegroundColor Cyan
    if ($DryRun) { break }
    $under = [System.Windows.Automation.AutomationElement]::FromPoint(
      (New-Object System.Windows.Point($hit.X, $hit.Y)))
    if (-not $under -or (($under.Current.Name -replace '\s+', ' ').Trim() -ne $hit.Name)) {
      throw "ABORT: taskbar button is covered or moved"
    }
    [void](Invoke-PhysicalClick $hit.X $hit.Y)
    Start-Sleep -Milliseconds 700
  }

  'at' {
    if ($Arg1 -notmatch '^\s*(-?\d+)\s*,\s*(-?\d+)\s*$') { throw "usage: at <x>,<y>" }
    $x = [int]$Matches[1]; $y = [int]$Matches[2]
    $pt = New-Object System.Windows.Point($x, $y)
    $el = [System.Windows.Automation.AutomationElement]::FromPoint($pt)
    $u = $el.Current
    "uia:    [$($u.ControlType.ProgrammaticName -replace 'ControlType\.','')] name='$($u.Name)'"
    $native = $u.NativeWindowHandle
    $p = New-Object ScreenNative+POINT
    $p.X = $x; $p.Y = $y
    $hwnd = [ScreenNative]::WindowFromPoint($p)
    $root = [ScreenNative]::GetAncestor($hwnd, 2)
    [uint32]$procId = 0
    [void][ScreenNative]::GetWindowThreadProcessId($root, [ref]$procId)
    $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
    "window: pid=$procId proc=$($proc.ProcessName) title='$($proc.MainWindowTitle)'"
    "hwnd:   at-point=$hwnd root=$root"
  }

  'read' {
    $p = Get-TargetWindow $Arg1
    $el = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
    $cond = New-Object System.Windows.Automation.PropertyCondition(
      [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
      [System.Windows.Automation.ControlType]::Text)
    $texts = $el.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond) |
      ForEach-Object { $_.Current.Name } |
      Where-Object { $_.Trim() } |
      Select-Object -Unique -First $Limit
    $texts
  }

  'type' {
    if (-not $Arg1) { throw "need text to type" }
    [System.Windows.Forms.SendKeys]::SendWait($Arg1)
    Write-Host "typed $($Arg1.Length) chars" -ForegroundColor Green
  }

  'key' {
    if (-not $Arg1) { throw "need a key combo like ^c or {ENTER}" }
    [System.Windows.Forms.SendKeys]::SendWait($Arg1)
    Write-Host "sent $Arg1" -ForegroundColor Green
  }
}
