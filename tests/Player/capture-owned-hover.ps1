# Read-only pixel observer for the exact visible production hover HWND. No input,
# fallback renderer, desktop-wide capture, or production hooks.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
public static class OwnedHoverPixels {
 [StructLayout(LayoutKind.Sequential)] struct Rect { public int l,t,r,b; }
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h,uint cmd);
 [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr v);
 public static object Capture(long handle,uint pid,string file) {
  IntPtr h=new IntPtr(handle);uint actual,foreground;
  GetWindowThreadProcessId(h,out actual);GetWindowThreadProcessId(GetForegroundWindow(),out foreground);
  var name=new StringBuilder(256);GetClassName(h,name,256);
  if(actual!=pid||foreground!=pid||name.ToString()!="DSE.Production.TimelineHover"||!IsWindowVisible(h))throw new Exception("exact-owned-visible-foreground-popup-required");
  uint owner;GetWindowThreadProcessId(GetWindow(h,4),out owner);if(owner!=pid)throw new Exception("popup-owner-pid-mismatch");
  var prior=SetThreadDpiAwarenessContext(new IntPtr(-4));
  try {
   Rect rect;if(!GetWindowRect(h,out rect))throw new Exception("popup-rect");
   int width=rect.r-rect.l,height=rect.b-rect.t;
   if(width<200||width>700||height<140||height>500)throw new Exception("bounded-popup-size");
   using(var image=new Bitmap(width,height,PixelFormat.Format32bppArgb)) {
    using(var g=Graphics.FromImage(image))g.CopyFromScreen(rect.l,rect.t,0,0,new Size(width,height),CopyPixelOperation.SourceCopy);
    // Read only a conservative interior of the native imageRect, never footer,
    // rounded border or adjacent desktop. Geometry itself is checked separately.
    double scale=width/216.0;
    var crop=new Rectangle((int)Math.Ceiling(10*scale),(int)Math.Ceiling(10*scale),(int)Math.Floor(196*scale),(int)Math.Floor(108*scale));
    using(var pixels=image.Clone(crop,PixelFormat.Format32bppArgb)) {
     var data=pixels.LockBits(new Rectangle(0,0,pixels.Width,pixels.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
     byte[] bytes=new byte[Math.Abs(data.Stride)*data.Height];try{Marshal.Copy(data.Scan0,bytes,0,bytes.Length);}finally{pixels.UnlockBits(data);}
     string hash;using(var sha=SHA256.Create())hash=BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();
     var colors=new System.Collections.Generic.HashSet<int>();for(int y=0;y<pixels.Height;y+=3)for(int x=0;x<pixels.Width;x+=3)colors.Add(pixels.GetPixel(x,y).ToArgb());
     if(!String.IsNullOrEmpty(file))image.Save(file,ImageFormat.Png);
     return new { hwnd=handle,pid=actual,x=rect.l,y=rect.t,width,height,imageHash=hash,distinctImageColors=colors.Count,border=image.GetPixel(width/2,0).ToArgb().ToString("x8"),footer=image.GetPixel(width/2,height-(int)Math.Round(5*scale)).ToArgb().ToString("x8"),at=DateTime.UtcNow.ToString("o"),qpc=System.Diagnostics.Stopwatch.GetTimestamp(),scope="Exact visible owned popup screen pixels; image interior only; no temporal/latency guarantee" };
    }
   }
  }finally{SetThreadDpiAwarenessContext(prior);}
 }
}
'@ -ReferencedAssemblies System.Drawing
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
while ($null -ne ($line = [Console]::ReadLine())) {
    try { $v=$line | ConvertFrom-Json; $value=[OwnedHoverPixels]::Capture([long]$v.hwnd,[uint32]$v.pid,[string]$v.file); @{id=$v.id;ok=$true;value=$value} | ConvertTo-Json -Compress }
    catch { @{id=$v.id;ok=$false;error=$_.Exception.Message} | ConvertTo-Json -Compress }
}
