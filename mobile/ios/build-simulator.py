#!/usr/bin/env python3
"""Build two local simulator .app bundles with the installed Apple SDK, no account."""
import os
import pathlib
import plistlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent
ROLES = (("Customer", "customer", "com.autogo.mobile.customer"), ("Partner", "provider", "com.autogo.mobile.partner"))

def main():
    if sys.platform != "darwin":
        raise SystemExit("The iOS SDK requires macOS + Xcode. Android can be built on Linux.")
    arch = subprocess.check_output(["uname", "-m"], text=True).strip()
    if arch not in ("arm64", "x86_64"):
        raise SystemExit("Unsupported simulator architecture")
    sdk = subprocess.check_output(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-path"], text=True).strip()
    os.umask(0o077)
    out = ROOT / "build"
    if out.is_symlink():
        raise SystemExit("Refuse symlink output directory")
    out.mkdir(exist_ok=True)
    for name, role, bundle in ROLES:
        app = out / ("AutoGo" + name + ".app")
        if app.exists():
            raise SystemExit("Output already exists: " + str(app) + " (move it aside before rebuilding)")
        app.mkdir()
        plist = dict(CFBundleDevelopmentRegion="en", CFBundleExecutable="AutoGo", CFBundleIdentifier=bundle,
                     CFBundleInfoDictionaryVersion="6.0", CFBundleName="AutoGo " + name,
                     CFBundleDisplayName="AutoGo " + name, CFBundlePackageType="APPL",
                     CFBundleShortVersionString="0.1.0", CFBundleVersion="1",
                     CFBundleSupportedPlatforms=["iPhoneSimulator"], MinimumOSVersion="16.0",
                     UIDeviceFamily=[1,2], UILaunchScreen={}, AutoGoRole=role,
                     NSAppTransportSecurity={"NSAllowsLocalNetworking":True},
                     NSLocationWhenInUseUsageDescription="Share location only for the current AutoGo demo when you choose to.",
                     NSCameraUsageDescription="Select service evidence photos for your active demo visit.",
                     NSPhotoLibraryUsageDescription="Select fictional service evidence photos.")
        with (app / "Info.plist").open("wb") as f:
            plistlib.dump(plist,f)
        # Original reviewed app icon, scaled using the system tool; no downloaded asset.
        icon = ROOT.parent.parent / "web/public/icons/icon-512.png"
        subprocess.run(["sips","-z","120","120",str(icon),"--out",str(app/"AppIcon.png")],check=True,stdout=subprocess.DEVNULL)
        plist["CFBundleIcons"]={"CFBundlePrimaryIcon":{"CFBundleIconFiles":["AppIcon"],"UIPrerenderedIcon":False}}
        with (app/"Info.plist").open("wb") as f:
            plistlib.dump(plist,f)
        subprocess.run(["xcrun","--sdk","iphonesimulator","swiftc","-sdk",sdk,
                        "-target",arch+"-apple-ios16.0-simulator","-parse-as-library",
                        str(ROOT/"AutoGoApp.swift"),"-o",str(app/"AutoGo")],check=True)
        subprocess.run(["codesign","--force","--sign","-",str(app)],check=True)
        print("Simulator build candidate:",app)
if __name__ == "__main__":
    main()
