import UIKit
import Capacitor
import WebKit

// 韓国版アプリの画面（2026-12-19。日本版 Shioya_football2/ios/App/App/ViewController.swift から、ログイン・広告・アイコンのプラグインを除いて写したもの）
// ・ズーム禁止、文字の選択の禁止
// ・画面を移るときのちらつき（前の画面が消えて、新しい画面が描かれるまでの空白）を、前の画面の写しを重ねて見せない
// ・左の端から右へなぞると前の画面に戻る（韓国版のページには「戻る」ボタンが無いため）
// ・App Store 用のスクリーンショットを撮るときの起動の引数 -screenshotMode
class ViewController: CAPBridgeViewController {

    override func viewDidLoad() {
        super.viewDidLoad()

        // --- 画面表示の最適化（ズーム禁止・ノッチ対策） ---
        let setupScript = """
            var style = document.createElement('style');
            style.innerHTML = '* { -webkit-user-select: none !important; -webkit-touch-callout: none !important; } input, textarea { -webkit-user-select: text !important; }';
            document.head.appendChild(style);
            var meta = document.createElement('meta');
            meta.name = 'viewport';
            meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
            document.getElementsByTagName('head')[0].appendChild(meta);
            document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
        """
        let userScript = WKUserScript(source: setupScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        self.webView?.configuration.userContentController.addUserScript(userScript)

        // App Store 用のスクリーンショットを撮るとき（起動の引数 -screenshotMode。ふつうの起動では付かない）
        // 今の韓国版には広告が無いので見た目は変わらないが、日本版と同じ印（html[data-shot]）を付けておく
        if ProcessInfo.processInfo.arguments.contains("-screenshotMode") {
            let shot = WKUserScript(source: "document.documentElement.setAttribute('data-shot', '1');", injectionTime: .atDocumentStart, forMainFrameOnly: true)
            self.webView?.configuration.userContentController.addUserScript(shot)
        }

        // 起動の絵と同じ色（上の帯の色 #290F0E）を、画面が描かれる前の地の色に（白い一瞬を出さない）
        let splashColor = UIColor(red: 0x29 / 255.0, green: 0x0F / 255.0, blue: 0x0E / 255.0, alpha: 1)
        self.view.backgroundColor = splashColor
        self.webView?.isOpaque = false
        self.webView?.backgroundColor = splashColor
        self.webView?.scrollView.backgroundColor = splashColor

        // 左の端からなぞって前の画面へ（枠ページは本番のページごとに別の画面として移るので、そのまま前のページに戻る）
        self.webView?.allowsBackForwardNavigationGestures = true

        // 画面を移るときの写し：移り始めたら前の画面の写しを上に重ね、新しい画面が描き終わったと theme.js が知らせたら（shioyaPaint）溶かして消す
        self.webView?.configuration.userContentController.add(PaintMessageHandler(owner: self), name: "shioyaPaint")
        // アプリの中で移るとき（theme.js の shioyaGo）は、ロード画面が描かれた後の本当の見た目を撮って重ねてから移る（2026-12-19。日本版と同じ）
        self.webView?.configuration.userContentController.add(LeaveMessageHandler(owner: self), name: "shioyaLeave")
        loadingObservation = self.webView?.observe(\.isLoading, options: [.new]) { [weak self] wv, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if wv.isLoading { self.showCover() } else { self.removeCover(after: 1.5) } // 知らせが来ないとき（外のサイトなど）の念のため
            }
        }
    }

    // ---- 画面を移るときの写し ----
    private var cover: UIView?
    private var coverToken = 0
    private var loadingObservation: NSKeyValueObservation?

    func showCover() {
        guard cover == nil, let wv = webView, let snap = wv.snapshotView(afterScreenUpdates: false) else { return }
        snap.frame = wv.frame
        snap.isUserInteractionEnabled = false // 写しはタップを受け止めない（描き終わってすぐのタップが効かないことがあったため。2026-12-19）
        view.insertSubview(snap, aboveSubview: wv)
        cover = snap
        coverToken += 1
        removeCover(after: 4.0) // 何かあっても4秒で外す
    }

    // theme.js の「移ります」（shioyaLeave）：今の見た目（ロード画面）を takeSnapshot で撮って重ね、撮れたら theme.js に移ってもらう。
    // snapshotView(afterScreenUpdates: false) は押す前の古い見た目を返すことがあり、ロード画面の後に前の画面が一瞬戻って見えたため
    func coverThenLeave() {
        let leave = { [weak self] in _ = self?.webView?.evaluateJavaScript("window.shioyaLeaveGo && window.shioyaLeaveGo()", completionHandler: nil) }
        guard cover == nil, let wv = webView else { leave(); return }
        let cfg = WKSnapshotConfiguration()
        cfg.afterScreenUpdates = true
        wv.takeSnapshot(with: cfg) { [weak self] image, _ in
            guard let self = self, let image = image, let wv = self.webView, self.cover == nil else { leave(); return }
            let iv = UIImageView(image: image)
            iv.frame = wv.frame
            iv.contentMode = .scaleToFill
            iv.isUserInteractionEnabled = false
            self.view.insertSubview(iv, aboveSubview: wv)
            self.cover = iv
            self.coverToken += 1
            self.removeCover(after: 4.0) // 何かあっても4秒で外す
            leave()
        }
    }

    func removeCover(after delay: TimeInterval = 0) {
        guard cover != nil else { return }
        let token = coverToken
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self = self, let c = self.cover, token == self.coverToken else { return }
            self.cover = nil
            UIView.animate(withDuration: 0.12, animations: { c.alpha = 0 }, completion: { _ in c.removeFromSuperview() })
        }
    }
}

// theme.js からの「描き終わった」の知らせ（webkit.messageHandlers.shioyaPaint）。強い参照の輪を作らないよう、間に挟む
class PaintMessageHandler: NSObject, WKScriptMessageHandler {
    weak var owner: ViewController?
    init(owner: ViewController) { self.owner = owner }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        DispatchQueue.main.async { self.owner?.removeCover() }
    }
}

// theme.js からの「移ります」の知らせ（webkit.messageHandlers.shioyaLeave）
class LeaveMessageHandler: NSObject, WKScriptMessageHandler {
    weak var owner: ViewController?
    init(owner: ViewController) { self.owner = owner }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        DispatchQueue.main.async { self.owner?.coverThenLeave() }
    }
}
