import SwiftUI

/// What makes this clip look like Rule Runner: its colours, its fonts and the game files it runs
enum Look {
    static let scripts = ["rules"]
    static let edge: CGFloat = 0, tipHeight: CGFloat = 46       // the space beside the drawing, and above it for the tip
    static let page = Color(hex: 0x59c3d3), onPage = Color(hex: 0x17265c), shade = Color(hex: 0x17265c).opacity(0.55)
    static let card = Color(hex: 0xffffff), ink = Color(hex: 0x17265c), star = Color(hex: 0xffc928)
    static let main = (back: Color(hex: 0xffc928), text: Color(hex: 0x17265c)), second = (back: Color(hex: 0xe4edff), text: Color(hex: 0x17265c))
    static func title(_ size: CGFloat) -> Font { .custom("ClipFont-900", size: size, relativeTo: .title) }
    static func button(_ size: CGFloat) -> Font { .custom("ClipFont-900", size: size, relativeTo: .body) }
    static func text(_ size: CGFloat) -> Font { .custom("ClipFont-700", size: size, relativeTo: .body) }
}
