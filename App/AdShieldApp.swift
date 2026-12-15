import SwiftUI

@main
struct AdShieldApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}

struct ContentView: View {
    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "shield.lefthalf.filled")
                .font(.system(size: 64))
                .foregroundColor(.blue)
            Text("AdShield")
                .font(.title)
                .bold()
            Text("广告弹窗拦截已就绪")
                .foregroundColor(.secondary)
            Text("请打开 iOS「设置 > Safari > 扩展 > AdShield」，开启开关并把权限设为「所有网站」。")
                .font(.footnote)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 24)
                .foregroundColor(.secondary)
        }
        .padding()
    }
}
