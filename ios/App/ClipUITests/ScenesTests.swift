import SwiftUI
import UIKit
import XCTest

/// Plays the scenes of scenes.js in JavaScriptCore, draws them with the clip's own code and compares them with the browser's pictures.
/// If the drawings changed on purpose, make new pictures with tools/clip-scenes.js.
@MainActor final class ScenesTests: XCTestCase {
    private var stage: Stage!, size = CGSize.zero
    private let bundle = Bundle(for: ScenesTests.self)

    override func setUp() async throws {
        continueAfterFailure = true
        setenv("JSC_useJIT", "0", 1)                        // apps on a real iPhone run JavaScript without the fast compiler
        for f in bundle.urls(forResourcesWithExtension: "ttf", subdirectory: nil) ?? [] { CTFontManagerRegisterFontsForURL(f as CFURL, .process, nil) }
        stage = Stage(bundle: bundle, before: "var UI, tell = native.ui; native.ui = t => { UI = JSON.parse(t); tell(t); };")
        stage.js.exceptionHandler = { _, e in XCTFail("\(e!) \(e?.objectForKeyedSubscript("stack")?.toString() ?? "")") }
        stage.js.evaluateScript(try String(contentsOf: bundle.url(forResource: "scenes", withExtension: "js")!, encoding: .utf8))
        let s = stage.js.evaluateScript("SIZE")!; size = CGSize(width: s.atIndex(0).toDouble(), height: s.atIndex(1).toDouble())
    }

    func testScenes() throws {
        for i in 0..<Int(stage.js.evaluateScript("scenes.length").toInt32()) {
            let name = stage.js.evaluateScript("scenes[\(i)].name").toString()!, end = stage.js.evaluateScript("scenes[\(i)].end || ''").toString()!
            let ops = Stage.numbers(stage.js.evaluateScript("play(\(i))"))
            guard end.isEmpty else { XCTAssertEqual(stage.js.evaluateScript("UI.end ? UI.end.title : ''").toString(), end, name); continue }
            let mine = try pixels(XCTUnwrap(render(ops))), theirs = try pixels(XCTUnwrap(UIImage(contentsOfFile: bundle.path(forResource: "scene-\(i + 1)", ofType: "png")!)?.cgImage))
            compare(mine, theirs, "\(i + 1). \(name)")
        }
    }

    func testSpeed() {
        let begin = Date(); _ = stage.js.evaluateScript("play(0)")
        print(String(format: "SPEED %.2f s for the first second, %.2f s of it on pictures drawn once", Date().timeIntervalSince(begin), stage.pen.keeping))
        // Time this thread really worked, because GitHub's Macs are shared and may pause a test at any moment. The middle one of 120 pictures counts.
        let start = Date(), times = (0..<120).map { _ in
            let t = clock_gettime_nsec_np(CLOCK_THREAD_CPUTIME_ID); _ = Stage.numbers(stage.js.evaluateScript("T += 1 / 60; Clip.frame(T)")); return Double(clock_gettime_nsec_np(CLOCK_THREAD_CPUTIME_ID) - t) / 1e6
        }.sorted(), ms = times[60]
        print(String(format: "SPEED %.2f ms of JavaScript for each picture, slowest %.2f, %.2f by the clock", ms, times[119], Date().timeIntervalSince(start) / 120 * 1000))
        XCTAssertLessThan(ms, 16, "Too slow for 60 pictures a second")
    }

    private func render(_ ops: [Double]) -> CGImage? {
        let r = ImageRenderer(content: Canvas { [stage] c, _ in stage!.pen.draw(ops, c) }.frame(width: size.width, height: size.height).background(Color.white)); r.scale = 1
        return r.cgImage
    }
    private func pixels(_ image: CGImage) throws -> [UInt8] {
        let w = Int(size.width), h = Int(size.height); var out = [UInt8](repeating: 255, count: w * h * 4)
        XCTAssertEqual(image.width, w); XCTAssertEqual(image.height, h)
        let c = try XCTUnwrap(CGContext(data: &out, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
        c.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h)); return out
    }
    /// Compares the mean colour of blocks of 10 by 10 points, so that edges and letters may differ a little.
    private func compare(_ a: [UInt8], _ b: [UInt8], _ name: String) {
        let w = Int(size.width), h = Int(size.height); var map = "", sum = 0.0, bad = 0, all = 0
        for y in stride(from: 0, to: h - 9, by: 10) {
            for x in stride(from: 0, to: w - 9, by: 10) {
                var d = [0, 0, 0]
                for v in y..<y + 10 { for u in x..<x + 10 { for k in 0..<3 { let i = (v * w + u) * 4 + k; d[k] += Int(a[i]) - Int(b[i]) } } }
                let worst = Double(d.map(abs).max()!) / 100; sum += worst; all += 1; if worst > 24 { bad += 1 }
                map += worst > 24 ? String(min(9, Int(worst / 25))) : "."
            }
            map += "\n"
        }
        print(String(format: "SCENE %@: mean difference %.2f, %d of %d blocks differ", name, sum / Double(all), bad, all))
        if bad > all / 100 || sum / Double(all) > 3 { print(map); XCTFail("\(name) looks different from the browser") }
    }
}
