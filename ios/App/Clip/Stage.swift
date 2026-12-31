// Runs the demo and draws it. The rules and the drawings are the game's own JavaScript, run by JavaScriptCore, which is part of iOS.
// canvas.js turns each drawing step into numbers, and Pen below draws those numbers with SwiftUI. There is no web page anywhere.
import JavaScriptCore
import SwiftUI

@MainActor final class Stage: ObservableObject {
    struct UI: Decodable, Equatable { var left = "", leftText = "", right = "", tip = "", buttons: [Spot]? = nil, end: End? = nil }
    struct Spot: Decodable, Equatable, Identifiable { let id, label: String, x, y, w, h: Double }
    struct End: Decodable, Equatable { let title, line: String, stars: Int?, pitch, share: String?, help: Bool? }

    @Published private(set) var ui = UI()
    @Published private(set) var ops: [Double] = []
    let js = JSContext()!
    let pen = Pen()
    private(set) var size = CGSize.zero
    private var clip: JSValue!, link: CADisplayLink?, time = 0.0

    var running = false {
        didSet {
            guard running != oldValue else { return }
            link?.invalidate(); link = nil
            guard running else { return }
            let l = CADisplayLink(target: Beat(self), selector: #selector(Beat.tick)); l.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
            #if DEBUG
            if Stage.slow { l.preferredFrameRateRange = CAFrameRateRange(minimum: 4, maximum: 6, preferred: 5) }
            #endif
            l.add(to: .main, forMode: .common); link = l
        }
    }

    init(bundle: Bundle = .main, before: String = "") {
        js.exceptionHandler = { _, e in
            let text = "\(e?.toString() ?? "") \(e?.objectForKeyedSubscript("stack")?.toString() ?? "")"
            assertionFailure(text); print("Demo error:", text)
        }
        let native = JSValue(newObjectIn: js)!, pen = pen
        func give(_ name: String, _ f: Any) { native.setObject(f, forKeyedSubscript: name as NSString) }
        let string: @convention(block) (String) -> Int = { s in MainActor.assumeIsolated { pen.strings.append(s); return pen.strings.count - 1 } }
        let measure: @convention(block) (String, Double, Double) -> Double = { t, w, s in MainActor.assumeIsolated { pen.width(t, Int(w), s) } }
        let image: @convention(block) (JSValue, Double, Double) -> Int = { v, w, h in MainActor.assumeIsolated { pen.keep(Stage.numbers(v), w, h) } }
        let tone: @convention(block) (Double, Double, Double, String, Double, Double) -> Void = { a, b, l, t, v, at in MainActor.assumeIsolated { Sound.tone(a, b, l, t, v, at) } }
        let buzz: @convention(block) (String) -> Void = { k in MainActor.assumeIsolated { Sound.buzz(k) } }
        let show: @convention(block) (String) -> Void = { [weak self] text in
            guard let ui = try? JSONDecoder().decode(UI.self, from: Data(text.utf8)) else { return assertionFailure("Unreadable: \(text)") }
            DispatchQueue.main.async { self?.ui = ui }
        }
        give("string", string); give("measure", measure); give("image", image); give("tone", tone); give("buzz", buzz); give("ui", show)
        native.setObject(UIAccessibility.isReduceMotionEnabled, forKeyedSubscript: "calm" as NSString)
        js.setObject(native, forKeyedSubscript: "native" as NSString)
        js.evaluateScript(before)
        for name in ["canvas"] + Look.scripts + ["clip"] {
            let url = bundle.url(forResource: name, withExtension: "js")!
            js.evaluateScript(try! String(contentsOf: url, encoding: .utf8), withSourceURL: url)
        }
        clip = js.objectForKeyedSubscript("Clip")
    }

    func resize(_ s: CGSize) {
        guard s.width > 1, s.height > 1, s != size else { return }
        let first = size == .zero
        size = s; clip.invokeMethod("resize", withArguments: [Double(s.width), Double(s.height)])
        #if DEBUG
        if first, let demo = ProcessInfo.processInfo.environment["CLIP_DEMO"] {      // lets a test jump ahead
            js.evaluateScript(demo); clip.invokeMethod("resize", withArguments: [Double(s.width), Double(s.height)])
        }
        #endif
        frame()
    }
    func act(_ id: String) { clip.invokeMethod("act", withArguments: [id]) }
    func touch(_ phase: String, _ id: Int, _ p: CGPoint) { clip.invokeMethod("touch", withArguments: [phase, id, Double(p.x), Double(p.y)]) }

    #if DEBUG
    static let slow = ProcessInfo.processInfo.environment["CLIP_SLOW"] != nil      // a simulator without a graphics chip can't draw 60 pictures a second
    #endif
    fileprivate func tick(_ now: Double) {
        #if DEBUG
        if Stage.slow, time > 0 { for _ in 0..<max(0, min(60, Int((now - time) * 30) - 1)) { time += 1.0 / 30; clip.invokeMethod("frame", withArguments: [time]) } }
        #endif
        time = now; if size.width > 0 { frame() }
    }
    private func frame() { if let v = clip.invokeMethod("frame", withArguments: [time]) { ops = Stage.numbers(v) } }

    /// Copies a Float64Array out of JavaScript
    static func numbers(_ v: JSValue) -> [Double] {
        let c = v.context.jsGlobalContextRef, o = JSValueToObject(c, v.jsValueRef, nil)
        guard let o, let p = JSObjectGetTypedArrayBytesPtr(c, o, nil) else { return [] }
        return Array(UnsafeBufferPointer(start: p.assumingMemoryBound(to: Double.self), count: JSObjectGetTypedArrayLength(c, o, nil)))
    }

    private final class Beat: NSObject {     // the display link holds this, so it can't keep the stage alive
        weak var stage: Stage?
        init(_ s: Stage) { stage = s }
        @objc func tick(_ l: CADisplayLink) { let t = l.timestamp; MainActor.assumeIsolated { stage?.tick(t) } }
    }
}

/// Draws the numbers written by canvas.js. The order of the steps is listed there.
@MainActor final class Pen {
    var strings: [String] = []
    private var images: [Image] = [], fonts: [Int: UIFont] = [:]
    private(set) var keeping = 0.0                      // seconds spent on pictures that are drawn once, for the speed test

    func font(_ weight: Int, _ size: Double) -> UIFont {
        let key = weight * 100_000 + Int((size * 10).rounded())
        if let f = fonts[key] { return f }
        let f = UIFont(name: "ClipFont-\(weight)", size: size) ?? { assertionFailure("No font \(weight)"); return .systemFont(ofSize: size) }()
        fonts[key] = f; return f
    }
    func width(_ t: String, _ weight: Int, _ size: Double) -> Double { Double((t as NSString).size(withAttributes: [.font: font(weight, size)]).width) }

    /// A picture that is drawn once and then reused, such as the background
    func keep(_ ops: [Double], _ w: Double, _ h: Double) -> Int {
        let start = CACurrentMediaTime(); defer { keeping += CACurrentMediaTime() - start }
        // The picture is painted straight into memory of our own. ImageRenderer's finished pictures now and then came out empty.
        let wide = Int((w * 3).rounded(.up)), high = Int((h * 3).rounded(.up)), r = ImageRenderer(content: Canvas { c, _ in self.draw(ops, c) }.frame(width: w, height: h))
        guard let paper = CGContext(data: nil, width: wide, height: high, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { images.append(Image(systemName: "questionmark")); return images.count - 1 }
        paper.scaleBy(x: 3, y: 3)
        for _ in 0..<3 {
            r.render { _, paint in paint(paper) }
            if let p = paper.data, (0..<paper.bytesPerRow * high / 4).contains(where: { p.load(fromByteOffset: $0 * 4, as: UInt32.self) != 0 }) { break }
            print("KEPT picture", images.count, "was empty")
        }
        images.append(Image(decorative: paper.makeImage()!, scale: 3)); return images.count - 1
    }

    private struct Style {
        var fill = GraphicsContext.Shading.color(.black), stroke = Color.black, width = 1.0, cap = CGLineCap.butt, join = CGLineJoin.miter, dash: [CGFloat] = []
    }

    func draw(_ o: [Double], _ context: GraphicsContext) {
        var c = context, s = Style(), kept: [(GraphicsContext, Style)] = [], path = Path(), i = 0
        let base = context.transform
        func n() -> Double { defer { i += 1 }; return o[i] }
        func color(_ v: Double) -> Color {
            let k = UInt32(v); return Color(.sRGB, red: Double(k >> 24) / 255, green: Double(k >> 16 & 255) / 255, blue: Double(k >> 8 & 255) / 255, opacity: Double(k & 255) / 255)
        }
        func matrix() -> CGAffineTransform { CGAffineTransform(a: n(), b: n(), c: n(), d: n(), tx: n(), ty: n()) }
        func point() -> CGPoint { CGPoint(x: n(), y: n()) }
        func rect() -> CGRect { CGRect(x: n(), y: n(), width: n(), height: n()) }
        /// A browser's "destination-in" also wipes everything outside the shape. Here a shape only touches what it covers, so the outside is wiped instead.
        func keepOnly(_ p: Path) {
            var out = c; out.blendMode = .destinationOut; out.opacity = 1; out.clip(to: p, options: .inverse)
            out.fill(Path(CGRect(x: -4000, y: -4000, width: 8000, height: 8000)), with: .color(.black))
        }
        while i < o.count {
            switch Int(n()) {
            case 1: kept.append((c, s))
            case 2: if let k = kept.popLast() { (c, s) = k }
            case 3: c.concatenate(matrix())
            case 4: c.transform = matrix().concatenating(base)
            case 5: c.opacity = n()
            case 6: s.fill = .color(color(n()))
            case 7: s.stroke = color(n())
            case 8: s.width = n()
            case 9: s.cap = [.butt, .round, .square][Int(n())]
            case 10: s.join = [.miter, .round, .bevel][Int(n())]
            case 11: s.dash = (0..<Int(n())).map { _ in CGFloat(n()) }
            case 12: path = Path()
            case 13: path.move(to: point())
            case 14: let p = point(); if path.isEmpty { path.move(to: p) } else { path.addLine(to: p) }
            case 15: let a = point(), p = point(); path.addQuadCurve(to: p, control: a)
            case 16: let a = point(), b = point(), p = point(); path.addCurve(to: p, control1: a, control2: b)
            case 17: path.closeSubpath()
            case 18:
                let p = point(), rx = max(n(), 0.001), ry = max(n(), 0.001), turn = n(), from = n(), to = n(), back = n() == 1, full = 2 * Double.pi
                var sweep = back ? from - to : to - from
                if sweep >= full { sweep = full } else { sweep = (sweep.truncatingRemainder(dividingBy: full) + full).truncatingRemainder(dividingBy: full) }
                let t = CGAffineTransform(translationX: p.x, y: p.y).rotated(by: turn).scaledBy(x: rx, y: ry)
                path.addRelativeArc(center: .zero, radius: 1, startAngle: .radians(from), delta: .radians(back ? -sweep : sweep), transform: t)
            case 19: path.addRect(rect())
            case 20:
                let r = rect(), tl = n(), tr = n(), br = n(), bl = n()
                if tl == tr, tr == br, br == bl { path.addRoundedRect(in: r, cornerSize: CGSize(width: tl, height: tl), style: .circular) }
                else { path.addPath(UnevenRoundedRectangle(topLeadingRadius: tl, bottomLeadingRadius: bl, bottomTrailingRadius: br, topTrailingRadius: tr, style: .circular).path(in: r)) }
            case 21: if c.blendMode == .destinationIn { keepOnly(path) } else { c.fill(path, with: s.fill) }
            case 22:
                let style = StrokeStyle(lineWidth: s.width, lineCap: s.cap, lineJoin: s.join, dash: s.dash)
                if c.blendMode == .destinationIn { keepOnly(path.strokedPath(style)) } else { c.stroke(path, with: .color(s.stroke), style: style) }
            case 23: c.clip(to: path)
            case 24: c.fill(Path(rect()), with: s.fill)
            case 25: break                                   // each picture starts empty
            case 26: let k = Int(n()); c.draw(images[k], in: rect())
            case 27: text(strings[Int(n())], s.fill, 0)
            case 28: text(strings[Int(n())], .color(s.stroke), s.width / 2)
            case 29: c.blendMode = [.normal, .sourceAtop, .destinationIn, .destinationOut][Int(n())]
            case 30:
                let a = point(), b = point(), stops = (0..<Int(n())).map { _ in let at = n(); return Gradient.Stop(color: color(n()), location: at) }
                s.fill = .linearGradient(Gradient(stops: stops), startPoint: a, endPoint: b)
            case let k: assertionFailure("Unknown step \(k) at \(i)"); return
            }
        }
        /// Text placed the way a browser places it. An outline is the same text drawn around itself.
        func text(_ t: String, _ paint: GraphicsContext.Shading, _ around: Double) {
            let x = n(), y = n(), weight = Int(n()), size = n(), align = n(), line = Int(n()), f = font(weight, size)
            var r = c.resolve(Text(t).font(Font(f))); r.shading = paint
            let box = r.measure(in: CGSize(width: 10_000, height: 10_000)), up = Double(f.ascender), down = Double(-f.descender)
            let baseline = y + [0, size * up / (up + down) - size / 2, size * up / (up + down)][line]
            let at = CGPoint(x: x - Double(box.width) * align / 2, y: baseline - Double(r.firstBaseline(in: box)))
            guard around > 0 else { return c.draw(r, at: at, anchor: .topLeading) }
            for k in 0..<12 { let a = Double(k) * .pi / 6; c.draw(r, at: CGPoint(x: at.x + around * cos(a), y: at.y + around * sin(a)), anchor: .topLeading) }
        }
    }
}

/// The demo on screen: the drawing, a layer that feels every finger, and names for VoiceOver.
struct StageView: View {
    @ObservedObject var stage: Stage
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .topLeading) {
                Canvas { c, _ in stage.pen.draw(stage.ops, c) }.accessibilityHidden(true)
                Fingers(stage: stage).accessibilityHidden(true)
                ForEach(stage.ui.end == nil ? stage.ui.buttons ?? [] : []) { b in
                    Color.clear.frame(width: b.w, height: b.h)
                        .accessibilityElement().accessibilityLabel(b.label).accessibilityAddTraits(.isButton).accessibilityIdentifier(b.id)
                        .accessibilityAction { stage.act(b.id) }
                        .offset(x: b.x, y: b.y).allowsHitTesting(false)
                }
            }
            .onAppear { stage.resize(g.size) }
            .onChange(of: g.size) { stage.resize($0) }
        }
    }
}

private struct Fingers: UIViewRepresentable {
    let stage: Stage
    func makeUIView(context: Context) -> Pad { let v = Pad(); v.stage = stage; v.isMultipleTouchEnabled = true; return v }
    func updateUIView(_ v: Pad, context: Context) {}
    final class Pad: UIView {
        weak var stage: Stage?
        private func send(_ phase: String, _ touches: Set<UITouch>) { for t in touches { stage?.touch(phase, t.hash, t.location(in: self)) } }
        override func touchesBegan(_ t: Set<UITouch>, with e: UIEvent?) { send("down", t) }
        override func touchesMoved(_ t: Set<UITouch>, with e: UIEvent?) { send("move", t) }
        override func touchesEnded(_ t: Set<UITouch>, with e: UIEvent?) { send("up", t) }
        override func touchesCancelled(_ t: Set<UITouch>, with e: UIEvent?) { send("cancel", t) }
    }
}

extension Color {
    init(hex: UInt32) { self.init(.sRGB, red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255) }
}
