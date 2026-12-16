// Every mouse of this Mac on its own (USB, Bluetooth, the trackpad), for the Kinsman desktop app (desktop/mice.js), as ios/RokFunnel/MacMice.swift.
// Out (a JSON object a line): {"t":"add","id":"m1","name":"..."} {"t":"del","id":"m1"} {"t":"in","id":"m1","dx":1,"dy":2,"wx":0,"wy":0,"b":1}
//   {"t":"taken","id":"m1","on":true} {"t":"err","why":"..."}
//   {"t":"mt","n":3,"x":0.41,"y":0.62}: three or more fingers on a trackpad (where they are, between 0 and 1; y from the top); n 0 when they lift
// In (a line each): take <id> | give <id> | all (give every one back).  Needs Input Monitoring (System Settings > Privacy & Security).
// Build: swiftc -O -o mice-mac-<arch> -target <arch>-apple-macos11 mice-mac.swift; lipo -create.
import Foundation
import IOKit.hid

final class Mice {
    struct M { var name: String; var dx = 0, dy = 0, wx = 0, wy = 0, b = 0, sentB = 0 }
    var mice: [String: M] = [:], devs: [String: IOHIDDevice] = [:], ids: [IOHIDDevice: String] = [:], seized: [String: IOHIDDevice] = [:]
    var last: [String: (UInt32, UInt64)] = [:]
    var next = 1
    let man = IOHIDManagerCreate(kCFAllocatorDefault, IOOptionBits(kIOHIDOptionsTypeNone))

    func say(_ o: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: o), var s = String(data: d, encoding: .utf8) else { return }
        s += "\n"; FileHandle.standardOutput.write(s.data(using: .utf8)!)
    }
    func prop(_ d: IOHIDDevice, _ k: String) -> Any? { IOHIDDeviceGetProperty(d, k as CFString) }

    func start() {
        let match: [[String: Int]] = [[kIOHIDDeviceUsagePageKey: kHIDPage_GenericDesktop, kIOHIDDeviceUsageKey: kHIDUsage_GD_Mouse],
                                      [kIOHIDDeviceUsagePageKey: kHIDPage_GenericDesktop, kIOHIDDeviceUsageKey: kHIDUsage_GD_Pointer]]
        IOHIDManagerSetDeviceMatchingMultiple(man, match as CFArray)
        let ctx = Unmanaged.passUnretained(self).toOpaque()
        IOHIDManagerRegisterDeviceMatchingCallback(man, { c, _, _, d in Unmanaged<Mice>.fromOpaque(c!).takeUnretainedValue().added(d) }, ctx)
        IOHIDManagerRegisterDeviceRemovalCallback(man, { c, _, _, d in Unmanaged<Mice>.fromOpaque(c!).takeUnretainedValue().removed(d) }, ctx)
        IOHIDManagerRegisterInputValueCallback(man, { c, _, _, v in Unmanaged<Mice>.fromOpaque(c!).takeUnretainedValue().value(v) }, ctx)
        IOHIDManagerScheduleWithRunLoop(man, CFRunLoopGetMain(), CFRunLoopMode.defaultMode.rawValue)
        let r = IOHIDManagerOpen(man, IOOptionBits(kIOHIDOptionsTypeNone))
        if r != kIOReturnSuccess || IOHIDCheckAccess(kIOHIDRequestTypeListenEvent) != kIOHIDAccessTypeGranted {
            IOHIDRequestAccess(kIOHIDRequestTypeListenEvent)
            say(["t": "err", "why": "access"])
        }
        // what was moved, 120 times a second
        Timer.scheduledTimer(withTimeInterval: 1.0 / 120, repeats: true) { _ in self.flush() }
        // commands
        DispatchQueue.global().async {
            while let l = readLine() {
                let p = l.split(separator: " ").map(String.init)
                DispatchQueue.main.async {
                    if p.first == "take", p.count > 1 { self.take(p[1], true) }
                    if p.first == "give", p.count > 1 { self.take(p[1], false) }
                    if p.first == "all" { for id in self.seized.keys { self.take(id, false) } }
                }
            }
            DispatchQueue.main.async { for id in self.seized.keys { self.take(id, false) }; exit(0) }    // the app has gone: give everything back
        }
    }

    func added(_ d: IOHIDDevice) {
        if ids[d] != nil { return }
        // one mouse may be several HID interfaces: the first with this place and name
        let loc = prop(d, kIOHIDLocationIDKey) as? Int ?? 0
        let product = (prop(d, kIOHIDProductKey) as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "Mouse"
        if loc != 0, devs.values.contains(where: { (prop($0, kIOHIDLocationIDKey) as? Int ?? 0) == loc && (prop($0, kIOHIDProductKey) as? String) == product }) { return }
        let id = "m\(next)"; next += 1
        ids[d] = id; devs[id] = d
        let same = mice.values.filter { $0.name == product || $0.name.hasPrefix(product + " ") }.count
        let name = same == 0 ? product : "\(product) \(same + 1)"
        mice[id] = M(name: name)
        say(["t": "add", "id": id, "name": name])
    }

    func removed(_ d: IOHIDDevice) {
        guard let id = ids[d], devs[id] == d else { return }
        if seized[id] != nil { take(id, false) }
        ids[d] = nil; devs[id] = nil; mice[id] = nil; last[id] = nil
        say(["t": "del", "id": id])
    }

    func take(_ id: String, _ on: Bool) {
        guard let d = devs[id] else { return }
        if on == (seized[id] != nil) { say(["t": "taken", "id": id, "on": on]); return }
        if on {
            guard let own = IOHIDDeviceCreate(kCFAllocatorDefault, IOHIDDeviceGetService(d)) else { say(["t": "err", "id": id, "why": "no device"]); return }
            let r = IOHIDDeviceOpen(own, IOOptionBits(kIOHIDOptionsTypeSeizeDevice))
            if r != kIOReturnSuccess { IOHIDRequestAccess(kIOHIDRequestTypeListenEvent); say(["t": "err", "id": id, "why": "access"]); return }
            let ctx = Unmanaged.passUnretained(self).toOpaque()
            IOHIDDeviceRegisterInputValueCallback(own, { c, _, _, v in Unmanaged<Mice>.fromOpaque(c!).takeUnretainedValue().value(v) }, ctx)
            IOHIDDeviceScheduleWithRunLoop(own, CFRunLoopGetMain(), CFRunLoopMode.defaultMode.rawValue)
            seized[id] = own; ids[own] = id
        } else if let own = seized[id] {
            IOHIDDeviceRegisterInputValueCallback(own, nil, nil)
            IOHIDDeviceUnscheduleFromRunLoop(own, CFRunLoopGetMain(), CFRunLoopMode.defaultMode.rawValue)
            IOHIDDeviceClose(own, IOOptionBits(kIOHIDOptionsTypeSeizeDevice))
            seized[id] = nil; ids[own] = nil
        }
        if var m = mice[id] { m.b = 0; m.dx = 0; m.dy = 0; m.wx = 0; m.wy = 0; mice[id] = m }
        say(["t": "taken", "id": id, "on": on])
    }

    func value(_ v: IOHIDValue) {
        let el = IOHIDValueGetElement(v)
        guard let id = ids[IOHIDElementGetDevice(el)], var m = mice[id] else { return }
        let key = (UInt32(IOHIDElementGetCookie(el)), IOHIDValueGetTimeStamp(v))
        if let l = last[id], l == key { return }          // one value heard twice (the manager and the seized device)
        last[id] = key
        let page = Int(IOHIDElementGetUsagePage(el)), usage = Int(IOHIDElementGetUsage(el)), raw = IOHIDValueGetIntegerValue(v)
        if page == kHIDPage_GenericDesktop {
            if usage == kHIDUsage_GD_X { m.dx += raw } else if usage == kHIDUsage_GD_Y { m.dy += raw } else if usage == kHIDUsage_GD_Wheel { m.wy -= raw }
        } else if page == kHIDPage_Consumer && usage == 0x238 {
            m.wx += raw
        } else if page == kHIDPage_Button, usage >= 1, usage <= 16 {          // 4, 5: the side buttons (back, forward); 6 to 16: more, on some mice
            let bit = 1 << (usage - 1)
            if raw != 0 { m.b |= bit } else { m.b &= ~bit }
        }
        mice[id] = m
    }

    func flush() {
        for (id, var m) in mice where m.dx != 0 || m.dy != 0 || m.wx != 0 || m.wy != 0 || m.b != m.sentB {
            say(["t": "in", "id": id, "dx": m.dx, "dy": m.dy, "wx": m.wx, "wy": m.wy, "b": m.b])
            m.dx = 0; m.dy = 0; m.wx = 0; m.wy = 0; m.sentB = m.b
            mice[id] = m
        }
    }
}

// ---- fingers on the trackpad (MultitouchSupport, a part of macOS that isn't documented; what apps like BetterTouchTool use).
// A web page never learns how many fingers there are, so this tells the app, for 3 and 4 finger gestures in the games.
// Each finger: 96 bytes; at 20 its state (3 to 5: on the pad), at 32 and 36 where it is (0 to 1, y from the bottom).
typealias MTContactCallback = @convention(c) (Int32, UnsafeMutableRawPointer?, Int32, Double, Int32) -> Int32
let mtLock = NSLock(); var mtNow: (n: Int, x: Double, y: Double) = (0, 0, 0); var mtSent = 0, mtSentX = -1.0, mtSentY = -1.0
let mtFrame: MTContactCallback = { _, data, count, _, _ in
    guard let data = data else { return 0 }
    var n = 0, sx = 0.0, sy = 0.0
    for i in 0..<Int(max(0, min(count, 11))) { let f = data + i * 96, st = f.load(fromByteOffset: 20, as: Int32.self)
        if st >= 3 && st <= 5 { n += 1; sx += Double(f.load(fromByteOffset: 32, as: Float.self)); sy += Double(f.load(fromByteOffset: 36, as: Float.self)) } }
    mtLock.lock(); mtNow = n > 0 ? (n, sx / Double(n), 1 - sy / Double(n)) : (0, mtNow.x, mtNow.y); mtLock.unlock(); return 0
}
func startFingers() {
    guard let h = dlopen("/System/Library/PrivateFrameworks/MultitouchSupport.framework/MultitouchSupport", RTLD_NOW),
          let fList = dlsym(h, "MTDeviceCreateList"), let fReg = dlsym(h, "MTRegisterContactFrameCallback"), let fStart = dlsym(h, "MTDeviceStart") else { return }
    typealias L = @convention(c) () -> Unmanaged<CFMutableArray>?; typealias R = @convention(c) (UnsafeMutableRawPointer?, MTContactCallback) -> Void; typealias S = @convention(c) (UnsafeMutableRawPointer?, Int32) -> Void
    guard let list = unsafeBitCast(fList, to: L.self)()?.takeUnretainedValue() else { return }
    for i in 0..<CFArrayGetCount(list) { let d = UnsafeMutableRawPointer(mutating: CFArrayGetValueAtIndex(list, i)); unsafeBitCast(fReg, to: R.self)(d, mtFrame); unsafeBitCast(fStart, to: S.self)(d, 0) }
    // 3 fingers or more: where they are, about 60 times a second; once more when they lift
    Timer.scheduledTimer(withTimeInterval: 1.0 / 60, repeats: true) { _ in
        mtLock.lock(); let m = mtNow; mtLock.unlock(); let n = m.n >= 3 ? m.n : 0
        if n == 0 && mtSent == 0 { return }
        if n == mtSent && abs(m.x - mtSentX) < 0.001 && abs(m.y - mtSentY) < 0.001 { return }
        mtSent = n; mtSentX = m.x; mtSentY = m.y
        mice.say(["t": "mt", "n": n, "x": (m.x * 1000).rounded() / 1000, "y": (m.y * 1000).rounded() / 1000])
    }
}

setvbuf(stdout, nil, _IOLBF, 0)
let mice = Mice()
mice.start()
startFingers()
RunLoop.main.run()
