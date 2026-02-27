# Quick verification script for selenium and webdriver-manager
import sys
print("Python executable:", sys.executable)
print("Python version:", sys.version.splitlines()[0])

try:
    import selenium
    print("selenium version:", selenium.__version__)
except Exception as e:
    print("Failed to import selenium:", type(e).__name__, e)

try:
    from webdriver_manager import __version__ as wm_version
    print("webdriver-manager package version:", wm_version)
except Exception:
    try:
        # fallback import path
        import webdriver_manager
        print("webdriver-manager imported (no __version__ attribute)")
    except Exception as e:
        print("Failed to import webdriver-manager:", type(e).__name__, e)

# Check ChromeDriverManager import (do NOT call .install() to avoid downloading)
try:
    from webdriver_manager.chrome import ChromeDriverManager
    print("ChromeDriverManager import OK")
except Exception as e:
    print("Failed to import ChromeDriverManager:", type(e).__name__, e)

print("\nTo start Chrome with webdriver-manager, use the example in README.md or run:\n  from selenium import webdriver\n  from webdriver_manager.chrome import ChromeDriverManager\n  from selenium.webdriver.chrome.service import Service\n  from selenium.webdriver.chrome.options import Options\n  opts = Options()\n  opts.add_argument(\"--window-size=1080,1920\")\n  driver = webdriver.Chrome(service=Service(ChromeDriverManager().install()), options=opts)")