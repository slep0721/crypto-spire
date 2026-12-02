using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CryptoSpire
{
    internal static class Launcher
    {
        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new GameWindow());
        }
    }

    internal sealed class GameWindow : Form
    {
        private readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
        private readonly string gameDirectory = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "game");
        private FormWindowState previousState;

        public GameWindow()
        {
            Text = "Crypto Spire · 密碼學尖塔 v1.4.0 beta";
            BackColor = Color.FromArgb(16, 12, 20);
            ClientSize = new Size(1200, 720);
            MinimumSize = new Size(640, 400);
            StartPosition = FormStartPosition.CenterScreen;
            Controls.Add(view);
            Shown += StartGame;
        }

        private async void StartGame(object sender, EventArgs args)
        {
            try
            {
                if (!File.Exists(Path.Combine(gameDirectory, "index.html")))
                    throw new FileNotFoundException("請先完整解壓縮 Windows 遊戲資料夾。");

                string profile = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "CryptoSpire", "WindowsProfile");
                CoreWebView2Environment environment = await CoreWebView2Environment.CreateAsync(null, profile);
                await view.EnsureCoreWebView2Async(environment);
                view.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    "cryptospire.local", gameDirectory, CoreWebView2HostResourceAccessKind.DenyCors);
                view.CoreWebView2.ContainsFullScreenElementChanged += UpdateFullscreen;
                view.CoreWebView2.WindowCloseRequested += (s, e) => Close();
                view.Source = new Uri("https://cryptospire.local/index.html");
            }
            catch (Exception error)
            {
                MessageBox.Show(this, "無法啟動遊戲。請確認遊戲檔案已完整解壓縮，且電腦已安裝 Microsoft Edge WebView2 Runtime。\r\n\r\n" + error.Message,
                    Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }

        private void UpdateFullscreen(object sender, object args)
        {
            if (view.CoreWebView2.ContainsFullScreenElement)
            {
                previousState = WindowState;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
                return;
            }

            FormBorderStyle = FormBorderStyle.Sizable;
            WindowState = previousState;
        }
    }
}
