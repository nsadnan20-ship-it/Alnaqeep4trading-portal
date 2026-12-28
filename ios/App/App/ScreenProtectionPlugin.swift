import Foundation
import UIKit
import Capacitor

/**
 * حماية الشاشة على iOS ضمن حدود Apple:
 *  - إخفاء المحتوى في App Switcher (طبقة تمويه عند الخروج من النشاط).
 *  - إخفاء المحتوى فور بدء تسجيل الشاشة (isCaptured).
 *  - اكتشاف التقاط Screenshot (لا يمكن منعه على iOS).
 * صامت: لا رسائل ولا تنبيهات للمستخدم.
 */
@objc(ScreenProtectionPlugin)
public class ScreenProtectionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScreenProtectionPlugin"
    public let jsName = "ScreenProtection"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setEnabled", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isEnabled", returnType: CAPPluginReturnPromise)
    ]

    private static var enabled = true
    private var veil: UIView?

    public override func load() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(onResign), name: UIApplication.willResignActiveNotification, object: nil)
        center.addObserver(self, selector: #selector(onActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        center.addObserver(self, selector: #selector(onCaptureChange), name: UIScreen.capturedDidChangeNotification, object: nil)
        center.addObserver(self, selector: #selector(onScreenshot), name: UIApplication.userDidTakeScreenshotNotification, object: nil)
        onCaptureChange()
    }

    @objc func setEnabled(_ call: CAPPluginCall) {
        ScreenProtectionPlugin.enabled = call.getBool("enabled", true)
        DispatchQueue.main.async { self.onCaptureChange() }
        call.resolve()
    }

    @objc func isEnabled(_ call: CAPPluginCall) {
        call.resolve(["enabled": ScreenProtectionPlugin.enabled])
    }

    // MARK: - الداخلي

    @objc private func onResign() { if ScreenProtectionPlugin.enabled { showVeil(true) } }
    @objc private func onActive() { showVeil(UIScreen.main.isCaptured && ScreenProtectionPlugin.enabled) }
    @objc private func onCaptureChange() { showVeil(UIScreen.main.isCaptured && ScreenProtectionPlugin.enabled) }

    @objc private func onScreenshot() {
        // إشعار صامت لطبقة الويب فقط (للتدقيق) — بدون أي واجهة.
        notifyListeners("screenshotTaken", data: [:])
    }

    private func showVeil(_ show: Bool) {
        DispatchQueue.main.async {
            guard let window = self.bridge?.viewController?.view.window else { return }
            if show {
                if self.veil == nil {
                    let view = UIView(frame: window.bounds)
                    view.backgroundColor = UIColor.black
                    view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
                    window.addSubview(view)
                    self.veil = view
                }
                window.bringSubviewToFront(self.veil!)
            } else {
                self.veil?.removeFromSuperview()
                self.veil = nil
            }
        }
    }
}
