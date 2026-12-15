# Every mouse of this Windows computer on its own (Raw Input), for the Kinsman desktop app (desktop/mice.js). Same lines as mice-mac.swift.
# Windows can't take a mouse away from its own pointer: a mouse on the TV still moves it too.
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows.Forms;
public class KinMice : NativeWindow {
  [StructLayout(LayoutKind.Sequential)] struct RID { public ushort page, usage; public uint flags; public IntPtr hwnd; }
  [StructLayout(LayoutKind.Sequential)] struct RIDL { public IntPtr h; public uint type; }
  [DllImport("user32.dll")] static extern bool RegisterRawInputDevices(RID[] d, uint n, uint size);
  [DllImport("user32.dll")] static extern uint GetRawInputData(IntPtr h, uint cmd, IntPtr data, ref uint size, uint hsize);
  [DllImport("user32.dll")] static extern uint GetRawInputDeviceList([Out] RIDL[] l, ref uint n, uint size);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern uint GetRawInputDeviceInfo(IntPtr h, uint cmd, StringBuilder data, ref uint size);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateFile(string p, uint a, uint s, IntPtr x, uint c, uint f, IntPtr t);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("hid.dll", CharSet = CharSet.Unicode)] static extern bool HidD_GetProductString(IntPtr h, StringBuilder b, int n);
  class M { public string name; public int dx, dy, b, sent; public double wx, wy; }
  Dictionary<IntPtr, M> mice = new Dictionary<IntPtr, M>(); object gate = new object();
  static void Say(string s) { Console.Out.WriteLine(s); Console.Out.Flush(); }
  static string Q(string s) { return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\""; }
  static string Id(IntPtr h) { return "w" + h.ToInt64().ToString(); }
  string NameOf(IntPtr h) {
    uint n = 0; GetRawInputDeviceInfo(h, 0x20000007, null, ref n); var sb = new StringBuilder((int)n + 1); GetRawInputDeviceInfo(h, 0x20000007, sb, ref n); string path = sb.ToString();
    if (path.Contains("RDP_MOU") || path.StartsWith(@"\\?\Root#")) return null;
    string name = "Mouse"; IntPtr f = CreateFile(path, 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
    if (f.ToInt64() != -1) { var b = new StringBuilder(256); if (HidD_GetProductString(f, b, 512) && b.Length > 0) name = b.ToString(); CloseHandle(f); }
    int same = 0; foreach (var m in mice.Values) if (m.name == name || m.name.StartsWith(name + " ")) same++;
    return same == 0 ? name : name + " " + (same + 1);
  }
  void Add(IntPtr h) { lock (gate) { if (mice.ContainsKey(h)) return; string n = NameOf(h); if (n == null) return; mice[h] = new M { name = n }; Say("{\"t\":\"add\",\"id\":" + Q(Id(h)) + ",\"name\":" + Q(n) + "}"); } }
  void Del(IntPtr h) { lock (gate) { if (mice.Remove(h)) Say("{\"t\":\"del\",\"id\":" + Q(Id(h)) + "}"); } }
  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x00FE) { if (m.WParam.ToInt32() == 1) Add(m.LParam); else Del(m.LParam); }
    if (m.Msg == 0x00FF) {
      uint size = 0, hs = (uint)(8 + 2 * IntPtr.Size); GetRawInputData(m.LParam, 0x10000003, IntPtr.Zero, ref size, hs);
      IntPtr buf = Marshal.AllocHGlobal((int)size);
      try {
        if (GetRawInputData(m.LParam, 0x10000003, buf, ref size, hs) == size && Marshal.ReadInt32(buf) == 0) {
          IntPtr h = Marshal.ReadIntPtr(buf, 8); int o = (int)hs;
          if (h != IntPtr.Zero) {
            if (!mice.ContainsKey(h)) Add(h);
            lock (gate) { M ms; if (mice.TryGetValue(h, out ms)) {
              int flags = Marshal.ReadInt16(buf, o), bf = (ushort)Marshal.ReadInt16(buf, o + 4), bd = Marshal.ReadInt16(buf, o + 6);
              if ((flags & 1) == 0) { ms.dx += Marshal.ReadInt32(buf, o + 12); ms.dy += Marshal.ReadInt32(buf, o + 16); }
              if ((bf & 1) != 0) ms.b |= 1; if ((bf & 2) != 0) ms.b &= ~1; if ((bf & 4) != 0) ms.b |= 2; if ((bf & 8) != 0) ms.b &= ~2; if ((bf & 16) != 0) ms.b |= 4; if ((bf & 32) != 0) ms.b &= ~4; if ((bf & 64) != 0) ms.b |= 8; if ((bf & 128) != 0) ms.b &= ~8; if ((bf & 256) != 0) ms.b |= 16; if ((bf & 512) != 0) ms.b &= ~16;
              if ((bf & 0x400) != 0) ms.wy -= bd / 120.0; if ((bf & 0x800) != 0) ms.wx += bd / 120.0;
            } }
          }
        }
      } finally { Marshal.FreeHGlobal(buf); }
    }
    base.WndProc(ref m);
  }
  void Flush() { lock (gate) { foreach (var kv in mice) { var m = kv.Value; if (m.dx == 0 && m.dy == 0 && m.wx == 0 && m.wy == 0 && m.b == m.sent) continue;
    Say("{\"t\":\"in\",\"id\":" + Q(Id(kv.Key)) + ",\"dx\":" + m.dx + ",\"dy\":" + m.dy + ",\"wx\":" + m.wx.ToString(System.Globalization.CultureInfo.InvariantCulture) + ",\"wy\":" + m.wy.ToString(System.Globalization.CultureInfo.InvariantCulture) + ",\"b\":" + m.b + "}"); m.dx = m.dy = m.wx = m.wy = 0; m.sent = m.b; } } }
  public static void Run() {
    var w = new KinMice(); var cp = new CreateParams(); cp.Parent = new IntPtr(-3); w.CreateHandle(cp);       // a window only for messages
    var r = new RID[] { new RID { page = 1, usage = 2, flags = 0x100 | 0x2000, hwnd = w.Handle } };            // mice, also while another window is in front, and their coming and going
    if (!RegisterRawInputDevices(r, 1, (uint)Marshal.SizeOf(typeof(RID)))) { Say("{\"t\":\"err\",\"why\":\"raw input\"}"); return; }
    uint n = 0; GetRawInputDeviceList(null, ref n, (uint)Marshal.SizeOf(typeof(RIDL))); var l = new RIDL[n]; GetRawInputDeviceList(l, ref n, (uint)Marshal.SizeOf(typeof(RIDL)));
    foreach (var d in l) if (d.type == 0) w.Add(d.h);
    var t = new System.Windows.Forms.Timer(); t.Interval = 8; t.Tick += (s, e) => w.Flush(); t.Start();
    // take / give: Windows can't take a mouse from its pointer, so only said back; the app gone (stdin closed): stop
    new Thread(() => { string line; while ((line = Console.In.ReadLine()) != null) { var p = line.Split(' '); if (p.Length > 1 && (p[0] == "take" || p[0] == "give")) Say("{\"t\":\"taken\",\"id\":" + Q(p[1]) + ",\"on\":" + (p[0] == "take" ? "true" : "false") + ",\"stays\":true}"); } Environment.Exit(0); }) { IsBackground = true }.Start();
    Application.Run();
  }
}
'@
[KinMice]::Run()
