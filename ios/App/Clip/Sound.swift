import AVFoundation
import UIKit

/// Short notes made in code, and taps of the haptic engine. Silent mode turns the sound off.
@MainActor enum Sound {
    private static let engine = AVAudioEngine()
    private static let format = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!
    private static let players = (0..<10).map { _ in AVAudioPlayerNode() }
    private static let light = UIImpactFeedbackGenerator(style: .light), heavy = UIImpactFeedbackGenerator(style: .heavy), result = UINotificationFeedbackGenerator()
    private static var turn = 0, ready = false

    static func buzz(_ kind: String) {
        switch kind {
        case "heavy": heavy.impactOccurred()
        case "success": result.notificationOccurred(.success)
        case "error": result.notificationOccurred(.error)
        default: light.impactOccurred(intensity: 0.7)
        }
    }

    /// One note that slides from one pitch to another and fades out, the same shape as in the game
    static func tone(_ from: Double, _ to: Double, _ length: Double, _ wave: String, _ volume: Double, _ delay: Double) {
        if !ready {
            ready = true
            try? AVAudioSession.sharedInstance().setCategory(.ambient)
            for p in players { engine.attach(p); engine.connect(p, to: engine.mainMixerNode, format: format) }
        }
        if !engine.isRunning { try? engine.start() }          // iOS stops it during a call or in the background
        let rate = format.sampleRate, skip = Int(max(0, delay) * rate), count = Int(length * rate)
        guard engine.isRunning, count > 0, from > 0, to > 0, let b = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(skip + count)), let out = b.floatChannelData?[0] else { return }
        b.frameLength = b.frameCapacity
        for i in 0..<skip { out[i] = 0 }
        var phase = 0.0, step = from / rate, loud = min(1, volume)
        let slide = pow(to / from, 1 / Double(count)), fade = pow(0.004, 1 / Double(count))
        for i in 0..<count {
            phase += step; phase -= floor(phase); step *= slide; loud *= fade
            let v: Double
            switch wave {
            case "sine": v = sin(phase * 2 * .pi)
            case "square": v = phase < 0.5 ? 1 : -1
            case "sawtooth": v = 2 * phase - 1
            default: v = 1 - 4 * abs(phase - 0.5)
            }
            out[skip + i] = Float(v * loud * min(1, Double(i) / 250))
        }
        let p = players[turn % players.count]; turn += 1
        p.stop(); p.scheduleBuffer(b); p.play()
    }
}
