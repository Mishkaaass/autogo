import SwiftUI
import UIKit
import WebKit

private let origin = URL(string: "http://localhost:8080")!
private let role: String = {
    let value = Bundle.main.object(forInfoDictionaryKey: "AutoGoRole") as? String
    precondition(value == "customer" || value == "provider", "Invalid app role")
    return value!
}()
private let entry = URL(string: "http://localhost:8080/?mobile=" + role)!

private func allowedPage(_ url: URL?) -> Bool {
    guard let url = url, let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
          parts.scheme == origin.scheme, parts.host == origin.host, parts.port == origin.port,
          parts.user == nil, parts.password == nil else { return false }
    if parts.path == "/offline.html" { return true }
    return parts.path == "/" && parts.queryItems?.filter { $0.name == "mobile" }.map { $0.value ?? "" } == [role]
}

@main
struct AutoGoApp: App {
    var body: some Scene { WindowGroup { LocalWorkspace() } }
}

struct LocalWorkspace: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WorkspaceController { WorkspaceController() }
    func updateUIViewController(_ controller: WorkspaceController, context: Context) {}
}

final class WorkspaceController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let browser: WKWebView = {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        return WKWebView(frame: .zero, configuration: configuration)
    }()
    private let failure = UILabel()
    private let retry = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        browser.isHidden = true
        browser.navigationDelegate = self
        browser.uiDelegate = self
        browser.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(browser)
        let guide = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            browser.topAnchor.constraint(equalTo: guide.topAnchor),
            browser.bottomAnchor.constraint(equalTo: guide.bottomAnchor),
            browser.leadingAnchor.constraint(equalTo: guide.leadingAnchor),
            browser.trailingAnchor.constraint(equalTo: guide.trailingAnchor)
        ])
        failure.text = "AutoGo mobile server is unavailable or incompatible. Start the mobile-enabled server on your Mac on port 8080. This version supports the iOS Simulator."
        failure.numberOfLines = 0
        failure.textAlignment = .center
        failure.backgroundColor = .systemBackground
        retry.setTitle("Reconnect", for: .normal)
        retry.addTarget(self, action: #selector(reconnect), for: .touchUpInside)
        let panel = UIStackView(arrangedSubviews: [failure, retry])
        panel.axis = .vertical
        panel.spacing = 16
        panel.backgroundColor = .systemBackground
        panel.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(panel)
        NSLayoutConstraint.activate([
            panel.centerYAnchor.constraint(equalTo: guide.centerYAnchor),
            panel.leadingAnchor.constraint(equalTo: guide.leadingAnchor, constant: 24),
            panel.trailingAnchor.constraint(equalTo: guide.trailingAnchor, constant: -24)
        ])
        failure.isHidden = true; retry.isHidden = true
        NotificationCenter.default.addObserver(self, selector: #selector(pauseSharing), name: UIApplication.didEnterBackgroundNotification, object: nil)
        reconnect()
    }

    deinit { NotificationCenter.default.removeObserver(self) }
    @objc private func reconnect() {
        failure.isHidden = true; retry.isHidden = true; browser.isHidden = true
        browser.load(URLRequest(url: entry, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15))
    }
    @objc private func pauseSharing() {
        browser.evaluateJavaScript("document.dispatchEvent(new Event('autogo-mobile-background'))", completionHandler: nil)
    }
    private func unavailable() {
        failure.isHidden = false; retry.isHidden = false; browser.isHidden = true
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.targetFrame?.isMainFrame == true && allowedPage(action.request.url) ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let status = (response.response as? HTTPURLResponse)?.statusCode ?? 0
        guard response.isForMainFrame, allowedPage(response.response.url), (200..<400).contains(status) else {
            if response.isForMainFrame { unavailable() }
            decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript("document.documentElement.dataset.autogoMobileRole || ''") { [weak self] value, error in
            guard let self = self else { return }
            if error == nil, (value as? String) == role, allowedPage(webView.url) {
                self.browser.isHidden = false; self.failure.isHidden = true; self.retry.isHidden = true
            } else { self.unavailable() }
        }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { unavailable() }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { unavailable() }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { unavailable() }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard frame.isMainFrame, allowedPage(frame.request.url), presentedViewController == nil else { completionHandler(); return }
        let alert = UIAlertController(title: "AutoGo", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard frame.isMainFrame, allowedPage(frame.request.url), presentedViewController == nil else { completionHandler(false); return }
        let alert = UIAlertController(title: "AutoGo", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Continue", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}
