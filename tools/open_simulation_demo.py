"""Small demo launcher to open a local simulation page using selenium + webdriver-manager.

Usage:
  python tools/open_simulation_demo.py \
      --url http://localhost:8765/simulations/v3/01_sync_pendulum_v3.html?record=true&rotate=true \
      --wait 15 --headless

This script will download a matching ChromeDriver via webdriver-manager if needed.
It is intentionally minimal and safe (it does not perform any recording/uploading).
"""
import argparse
import time
import os
from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from webdriver_manager.chrome import ChromeDriverManager


def main():
    p = argparse.ArgumentParser(description="Open a simulation page with Selenium (demo)")
    p.add_argument("--url", default="http://localhost:8765/index.html", help="Full URL to open")
    p.add_argument("--wait", type=int, default=10, help="Seconds to wait before quitting")
    p.add_argument("--headless", action="store_true", help="Run Chrome in headless mode")
    p.add_argument("--profile", default=None, help="Path to Chrome user-data-dir to reuse profile")
    args = p.parse_args()

    opts = Options()
    # vertical shorts resolution
    opts.add_argument("--window-size=1080,1920")
    # recommended flags for headless or CI
    if args.headless:
        # use the newer headless mode when available
        opts.add_argument("--headless=new")
        opts.add_argument("--disable-gpu")
        opts.add_argument("--no-sandbox")
    # reuse profile if provided
    if args.profile:
        opts.add_argument(f"user-data-dir={os.path.abspath(args.profile)}")

    print("Starting Chrome via webdriver-manager (may download ChromeDriver)...")
    driver = None
    try:
        driver = webdriver.Chrome(service=Service(ChromeDriverManager().install()), options=opts)
        print("Opening:", args.url)
        driver.get(args.url)
        print(f"Waiting {args.wait}s...")
        time.sleep(args.wait)
    finally:
        if driver:
            print("Quitting driver")
            try:
                driver.quit()
            except Exception:
                pass


if __name__ == "__main__":
    main()
