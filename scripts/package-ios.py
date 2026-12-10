#!/usr/bin/env python3
import os
import sys
import shutil
import zipfile
import hashlib

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest()

def find_candidate_artifacts():
    search_dirs = [
        "packages/player",
        "build",
        os.path.expanduser("~/Library/Developer/Xcode")
    ]
    
    print("=== Scanning directories for iOS artifacts ===")
    
    found_ipas = []
    found_xcarchives = []
    found_apps = []

    for base in search_dirs:
        if not os.path.exists(base):
            continue
        print(f"Scanning {base}...")
        for root, dirs, files in os.walk(base):
            # Check for existing .ipa
            for f in files:
                if f.endswith(".ipa") and not "Payload" in root:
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
                    apps_dir = os.path.join(archive_path, "Products", "Applications")
                    if os.path.exists(apps_dir):
                        for app in os.listdir(apps_dir):
                            if app.endswith(".app"):
                                found_xcarchives.append(os.path.join(apps_dir, app))
                    # Don't recurse further into xcarchive
                    dirs.remove(d)
                elif d.endswith(".app"):
                    if not "Payload" in root:
                        found_apps.append(os.path.join(root, d))
                    dirs.remove(d)

    return found_ipas, found_xcarchives, found_apps

def make_ipa_from_app(app_path, output_ipa):
    print(f"Packaging app bundle from: {app_path}")
    staging_dir = "ipa_staging"
    payload_dir = os.path.join(staging_dir, "Payload")
    
    if os.path.exists(staging_dir):
        shutil.rmtree(staging_dir)
    os.makedirs(payload_dir, exist_ok=True)
    
    app_name = os.path.basename(app_path)
    dest_app_dir = os.path.join(payload_dir, app_name)
    shutil.copytree(app_path, dest_app_dir, symlinks=True)
    
    print(f"Zipping Payload into {output_ipa}...")
    if os.path.exists(output_ipa):
        os.remove(output_ipa)

    with zipfile.ZipFile(output_ipa, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(staging_dir):
            for file in files:
                file_path = os.path.join(root, file)
                rel_path = os.path.relpath(file_path, staging_dir)
                zipf.write(file_path, rel_path)
                
    shutil.rmtree(staging_dir)
    print(f"Packaging completed.")

def main():
    output_ipa = "nuclear-ios.ipa"
    found_ipas, found_xcarchives, found_apps = find_candidate_artifacts()

    print(f"Found IPAs: {found_ipas}")
    print(f"Found xcarchive app bundles: {found_xcarchives}")
    print(f"Found standalone app bundles: {found_apps}")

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
        print("ERROR: No .ipa, .xcarchive, or .app found anywhere!")
        print("Dumping packages/player/src-tauri tree:")
        for root, dirs, files in os.walk("packages/player/src-tauri"):
            for name in files + dirs:
                print(os.path.join(root, name))
        sys.exit(1)

    if not os.path.exists(output_ipa) or os.path.getsize(output_ipa) < 1000:
        print(f"ERROR: {output_ipa} does not exist or is under 1000 bytes!")
        sys.exit(1)

    size = os.path.getsize(output_ipa)
    checksum = sha256_file(output_ipa)
    print("========================================")
    print(f" SUCCESS: {output_ipa} created!")
    print(f" Size: {size:,} bytes ({size / (1024 * 1024):.2f} MB)")
    print(f" SHA-256: {checksum}")
    print("========================================")

if __name__ == "__main__":
    main()
