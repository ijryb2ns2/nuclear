#!/usr/bin/env python3
import os
import sys
import shutil
import hashlib
import traceback

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest()

def is_valid_app_bundle(app_path):
    if not os.path.isdir(app_path):
        return False
    # Check for Info.plist
    info_plist = os.path.join(app_path, "Info.plist")
    if not os.path.exists(info_plist):
        return False
    # Check directory size > 500KB
    total_size = 0
    for r, d, files in os.walk(app_path):
        for f in files:
            fp = os.path.join(r, f)
            if not os.path.islink(fp):
                try:
                    total_size += os.path.getsize(fp)
                except Exception:
                    pass
    return total_size > 500 * 1024

def find_candidate_artifacts():
    search_dirs = [
        "packages/player/build",
        "packages/player/src-tauri/gen/apple",
        "packages/player",
        "build",
        os.path.expanduser("~/Library/Developer/Xcode/DerivedData"),
        "."
    ]
    
    print("=== Scanning directories for iOS artifacts ===")
    
    found_ipas = []
    found_xcarchives = []
    found_apps = []

    seen_dirs = set()

    for base in search_dirs:
        if not os.path.exists(base):
            continue
        base_abs = os.path.abspath(base)
        if base_abs in seen_dirs:
            continue
        seen_dirs.add(base_abs)
        
        print(f"Scanning {base}...")
        for root, dirs, files in os.walk(base):
            # Check for existing .ipa
            for f in files:
                if f.endswith(".ipa") and "Payload" not in root and f != "nuclear-ios.ipa":
                    full_path = os.path.join(root, f)
                    try:
                        sz = os.path.getsize(full_path)
                        if sz > 1000:
                            found_ipas.append((full_path, sz))
                    except Exception:
                        pass

            # Check for .xcarchive
            for d in list(dirs):
                if d.endswith(".xcarchive"):
                    archive_path = os.path.join(root, d)
                    print(f"Found xcarchive: {archive_path}")
                    apps_dir = os.path.join(archive_path, "Products", "Applications")
                    if os.path.exists(apps_dir):
                        for app in os.listdir(apps_dir):
                            if app.endswith(".app"):
                                app_full = os.path.join(apps_dir, app)
                                if is_valid_app_bundle(app_full):
                                    print(f"Found valid app inside xcarchive: {app_full}")
                                    found_xcarchives.append(app_full)
                    dirs.remove(d)
                elif d.endswith(".app"):
                    if "Payload" not in root and "node_modules" not in root:
                        app_full = os.path.join(root, d)
                        if is_valid_app_bundle(app_full):
                            print(f"Found valid app bundle: {app_full}")
                            found_apps.append(app_full)
                        else:
                            print(f"Skipping incomplete app bundle (missing Info.plist or < 500KB): {app_full}")
                    dirs.remove(d)

    def sort_score(p):
        name = os.path.basename(p).lower()
        score = 0
        if "packages/player/build" in p:
            score += 50
        if "build/release-iphoneos" in p.lower():
            score += 30
        if "nuclear" in name:
            score += 10
        if "release" in p.lower():
            score += 5
        if "deriveddata" in p.lower():
            score -= 20
        return score

    found_apps.sort(key=sort_score, reverse=True)
    found_xcarchives.sort(key=sort_score, reverse=True)

    return found_ipas, found_xcarchives, found_apps

def make_ipa_from_app(app_path, output_ipa):
    output_ipa_abs = os.path.abspath(output_ipa)
    print(f"Packaging app bundle from: {app_path}")
    print(f"::notice::Packaging app bundle: {app_path}")
    
    staging_dir = "ipa_staging"
    payload_dir = os.path.join(staging_dir, "Payload")
    
    if os.path.exists(staging_dir):
        shutil.rmtree(staging_dir)
    os.makedirs(payload_dir, exist_ok=True)
    
    app_name = os.path.basename(app_path)
    dest_app_dir = os.path.join(payload_dir, app_name)
    
    # Use native cp -R to preserve symlinks without Python copytree failures
    print(f"Copying {app_path} to {payload_dir}...")
    cp_cmd = f"cp -R '{os.path.abspath(app_path)}' '{os.path.abspath(payload_dir)}/'"
    ret = os.system(cp_cmd)
    if ret != 0 or not os.path.exists(dest_app_dir):
        print(f"::warning::cp -R returned code {ret}, trying shutil.copytree fallback")
        if os.path.exists(dest_app_dir):
            shutil.rmtree(dest_app_dir)
        shutil.copytree(app_path, dest_app_dir, symlinks=True, ignore_dangling_symlinks=True)

    print(f"Payload contents: {os.listdir(payload_dir)}")
    dest_size = sum(
        os.path.getsize(os.path.join(r, f))
        for r, _, files in os.walk(dest_app_dir)
        for f in files if not os.path.islink(os.path.join(r, f))
    )
    print(f"::notice::Staged {app_name} size: {dest_size:,} bytes")

    print(f"Zipping Payload into {output_ipa_abs}...")
    if os.path.exists(output_ipa_abs):
        os.remove(output_ipa_abs)

    # Use native zip -q -r -y to properly preserve Apple Framework directory symlinks
    zip_cmd = f"cd '{staging_dir}' && zip -q -r -y '{output_ipa_abs}' Payload"
    ret = os.system(zip_cmd)
    
    # If zip fails or didn't produce file, use macOS ditto fallback
    if ret != 0 or not os.path.exists(output_ipa_abs) or os.path.getsize(output_ipa_abs) < 1000:
        print(f"::warning::zip command returned {ret}, attempting ditto fallback")
        if os.path.exists(output_ipa_abs):
            os.remove(output_ipa_abs)
        ditto_cmd = f"cd '{staging_dir}' && ditto -c -k --sequesterRsrc --keepParent Payload '{output_ipa_abs}'"
        os.system(ditto_cmd)

    if os.path.exists(staging_dir):
        shutil.rmtree(staging_dir)
    print(f"Packaging step completed.")

def main():
    output_ipa = "nuclear-ios.ipa"
    found_ipas, found_xcarchives, found_apps = find_candidate_artifacts()

    print(f"\nSummary of findings:")
    print(f"  IPAs: {found_ipas}")
    print(f"  XCArchive Apps: {found_xcarchives}")
    print(f"  Standalone Apps: {found_apps}")

    if found_ipas:
        chosen_ipa = found_ipas[0][0]
        print(f"Using existing IPA: {chosen_ipa} ({found_ipas[0][1]} bytes)")
        if os.path.abspath(chosen_ipa) != os.path.abspath(output_ipa):
            shutil.copy2(chosen_ipa, output_ipa)
    elif found_xcarchives:
        chosen_app = found_xcarchives[0]
        print(f"Packaging app from xcarchive: {chosen_app}")
        make_ipa_from_app(chosen_app, output_ipa)
    elif found_apps:
        chosen_app = found_apps[0]
        print(f"Packaging standalone app: {chosen_app}")
        make_ipa_from_app(chosen_app, output_ipa)
    else:
        err_msg = "ERROR: No .ipa, .xcarchive, or .app found anywhere!"
        print(f"::error::{err_msg}")
        summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary_path:
            with open(summary_path, "a") as f:
                f.write(f"### {err_msg}\n")
        print("\nAll files in packages/player/src-tauri:")
        for root, dirs, files in os.walk("packages/player/src-tauri"):
            for name in files:
                print(os.path.join(root, name))
        sys.exit(1)

    if not os.path.exists(output_ipa) or os.path.getsize(output_ipa) < 1000:
        err_msg = f"ERROR: {output_ipa} does not exist or is under 1000 bytes!"
        print(f"::error::{err_msg}")
        sys.exit(1)

    size = os.path.getsize(output_ipa)
    checksum = sha256_file(output_ipa)
    banner = f"""
==================================================
 SUCCESS: iOS IPA Package Generated!
 File:     {output_ipa}
 Size:     {size:,} bytes ({size / (1024 * 1024):.2f} MB)
 SHA-256:  {checksum}
==================================================
"""
    print(banner)
    print(f"::notice::Successfully generated {output_ipa} ({size:,} bytes)")
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a") as f:
            f.write(f"```\n{banner}\n```\n")

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        err_msg = f"FATAL EXCEPTION in package-ios: {e}"
        print(f"::error::{err_msg}")
        traceback.print_exc()
        for line in traceback.format_exc().splitlines():
            print(f"::error::{line}")
        sys.exit(1)
