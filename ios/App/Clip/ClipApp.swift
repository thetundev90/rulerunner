// The App Clip: a short demo that plays without installing the game. No ads, purchases or data collection.
// It is native, because Apple's design guidelines tell App Clips not to use web views: Stage.swift draws the game, and everything around it is SwiftUI.
import StoreKit
import SwiftUI

@main struct ClipApp: App {
    var body: some Scene {
        WindowGroup { ClipView().preferredColorScheme(.light).dynamicTypeSize(...DynamicTypeSize.xxxLarge) }
    }
}

struct ClipView: View {
    @StateObject private var stage = Stage()
    @Environment(\.scenePhase) private var phase
    @State private var offer = false

    // Apple's own link to this clip. It needs no website and works once the game is on the App Store.
    private let link = URL(string: "https://appclip.apple.com/id?p=\(Bundle.main.bundleIdentifier ?? "")")!

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(stage.ui.left).font(Look.title(38)).monospacedDigit()
                Text(stage.ui.leftText).font(Look.text(17))
                Spacer()
                Text(stage.ui.right).font(Look.text(17)).monospacedDigit()
            }
            .accessibilityElement(children: .combine).accessibilityIdentifier("status")
            .padding(.horizontal, 16)
            Text(stage.ui.tip).font(Look.text(17)).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, minHeight: Look.tipHeight, alignment: .topLeading)
                .accessibilityIdentifier("tip")
                .padding(.horizontal, 16).padding(.bottom, 8)
            StageView(stage: stage)
                .padding(.horizontal, Look.edge)
                .ignoresSafeArea(edges: Look.edge == 0 ? .bottom : [])
        }
        .foregroundColor(Look.onPage)
        .padding(.top, 8).padding(.bottom, Look.edge == 0 ? 0 : 8)
        .background(Look.page.ignoresSafeArea())
        .overlay {
            if let end = stage.ui.end {
                ZStack(alignment: .top) {
                    Look.shade.ignoresSafeArea()
                    card(end)
                        .padding(EdgeInsets(top: 26, leading: 20, bottom: 18, trailing: 20))
                        .frame(maxWidth: 400)
                        .background(Look.card, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
                        .padding(.horizontal, 16).padding(.top, 70)
                        .accessibilityAddTraits(.isModal)
                }
                .foregroundColor(Look.ink)
                .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.2), value: stage.ui.end)
        .appStoreOverlay(isPresented: $offer) { SKOverlay.AppClipConfiguration(position: .bottom) }
        .onChange(of: stage.ui.end) { if $0?.pitch != nil { offer = true } }
        .onChange(of: phase) { stage.running = $0 == .active && stage.ui.end == nil }
        .onChange(of: stage.ui.end == nil) { stage.running = $0 && phase == .active }      // nothing moves behind the finish card, so nothing is drawn
        .onAppear { stage.running = true }
    }

    private func card(_ end: Stage.End) -> some View {
        VStack(spacing: 10) {
            Text(end.title).font(Look.title(36)).multilineTextAlignment(.center).accessibilityIdentifier(end.pitch == nil ? "failed" : "finished")
            if let stars = end.stars {
                HStack(spacing: 8) { ForEach(1..<4) { Image(systemName: "star.fill").foregroundColor($0 <= stars ? Look.star : Look.ink.opacity(0.15)) } }
                    .font(.system(size: 42)).accessibilityElement().accessibilityLabel("\(stars) of 3 stars")
            }
            paragraph(end.line)
            if let pitch = end.pitch {
                paragraph(pitch).padding(.vertical, 4)
                Button("Get the full game") {
                    offer = false
                    DispatchQueue.main.async { offer = true }     // shows Apple's download banner again if it was closed
                }
                .buttonStyle(Pill(look: Look.main))
                Button("Play again") { offer = false; stage.act("again") }.buttonStyle(Pill(look: Look.second))
                ShareLink("Challenge a friend", item: link, message: Text(end.share ?? "")).font(Look.button(18)).frame(minHeight: 44)
            } else {
                Button("Try again") { stage.act("retry") }.buttonStyle(Pill(look: Look.main)).padding(.top, 4)
                if end.help == true { Button("Show me how") { stage.act("help") }.buttonStyle(Pill(look: Look.second)) }
            }
        }
    }
    private func paragraph(_ text: String) -> some View {
        Text(text).font(Look.text(17)).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
    }
}

private struct Pill: ButtonStyle {
    let look: (back: Color, text: Color)
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.font(Look.button(21)).foregroundColor(look.text)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(look.back, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .offset(y: configuration.isPressed ? 2 : 0)
    }
}
