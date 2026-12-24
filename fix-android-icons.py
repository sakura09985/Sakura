#!/usr/bin/env python3
"""
Sakura Dry Cleaners — Bulletproof Android Launcher Icon Generator & Verifier
Fixes BOTH Testing APK AND Play Store AAB home-screen icons using repo's icon-512.png!

Add these 2 lines in .github/workflows/build-android.yml right AFTER `npx cap sync android` and BEFORE `./gradlew`:
    pip install Pillow
    python3 fix-android-icons.py

Optional verification right AFTER `./gradlew`:
    python3 fix-android-icons.py --verify android/app/build/outputs/apk/release/app-release.apk
    python3 fix-android-icons.py --verify android/app/build/outputs/bundle/release/app-release.aab
"""
import os
import sys
import zipfile
from PIL import Image, ImageDraw

BG_HEX = "#0A0E1A"
BG_RGBA = (10, 14, 26, 255)
RES_DIR = os.path.join("android", "app", "src", "main", "res")

LEGACY_SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

ADAPTIVE_FG_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}


def find_source_icon():
    for candidate in ("icon-512.png", "icon-192.png", "www/icon-512.png", "public/icon-512.png"):
        if os.path.isfile(candidate):
            return candidate
    raise FileNotFoundError("icon-512.png not found in repository root!")


def find_dark_source_icon():
    for candidate in ("icon-dark.png", "www/icon-dark.png", "icon-512.png", "icon-192.png"):
        if os.path.isfile(candidate):
            return candidate
    return find_source_icon()


def make_square_icon(src_img, size, padding_ratio=0.06):
    canvas = Image.new("RGBA", (size, size), BG_RGBA)
    inner = max(1, int(round(size * (1.0 - 2.0 * padding_ratio))))
    resized = src_img.resize((inner, inner), Image.Resampling.LANCZOS)
    offset = ((size - inner) // 2, (size - inner) // 2)
    canvas.paste(resized, offset, resized)
    return canvas


def make_round_icon(src_img, size):
    sq = make_square_icon(src_img, size, padding_ratio=0.08)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(sq, (0, 0), mask)
    return out


def make_adaptive_foreground(src_img, size):
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    inner = max(1, int(round(size * 0.66)))
    resized = src_img.resize((inner, inner), Image.Resampling.LANCZOS)
    offset = ((size - inner) // 2, (size - inner) // 2)
    canvas.paste(resized, offset, resized)
    return canvas


def generate_icons():
    src_path = find_source_icon()
    if not os.path.isdir(RES_DIR):
        raise FileNotFoundError(f"Android res directory not found: {RES_DIR} (run after npx cap add/sync android)")

    src_img = Image.open(src_path).convert("RGBA")
    dark_src_path = find_dark_source_icon()
    dark_src_img = Image.open(dark_src_path).convert("RGBA")
    print(f"[Sakura Icons] Light Source: {src_path} ({src_img.size[0]}x{src_img.size[1]})")
    print(f"[Sakura Icons] Dark Source : {dark_src_path} ({dark_src_img.size[0]}x{dark_src_img.size[1]})")

    for bad_vec in [
        os.path.join(RES_DIR, "drawable", "ic_launcher_foreground.xml"),
        os.path.join(RES_DIR, "drawable-v24", "ic_launcher_foreground.xml"),
        os.path.join(RES_DIR, "drawable", "ic_launcher_background.xml"),
    ]:
        if os.path.isfile(bad_vec):
            os.remove(bad_vec)
            print(f"[Sakura Icons] Removed default Capacitor vector: {bad_vec}")

    for folder, px in LEGACY_SIZES.items():
        dpath = os.path.join(RES_DIR, folder)
        os.makedirs(dpath, exist_ok=True)
        make_square_icon(src_img, px).save(os.path.join(dpath, "ic_launcher.png"), "PNG")
        make_round_icon(src_img, px).save(os.path.join(dpath, "ic_launcher_round.png"), "PNG")
        make_square_icon(dark_src_img, px).save(os.path.join(dpath, "ic_launcher_dark.png"), "PNG")
        make_round_icon(dark_src_img, px).save(os.path.join(dpath, "ic_launcher_dark_round.png"), "PNG")
        fg_px = ADAPTIVE_FG_SIZES[folder]
        make_adaptive_foreground(src_img, fg_px).save(os.path.join(dpath, "ic_launcher_foreground.png"), "PNG")
        make_adaptive_foreground(dark_src_img, fg_px).save(os.path.join(dpath, "ic_launcher_dark_foreground.png"), "PNG")
        print(f"[Sakura Icons] Generated {folder}: light+dark launcher={px}px, foreground={fg_px}px")

    val_dir = os.path.join(RES_DIR, "values")
    os.makedirs(val_dir, exist_ok=True)
    with open(os.path.join(val_dir, "ic_launcher_background.xml"), "w", encoding="utf-8") as f:
        f.write(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<resources>\n'
            f'    <color name="ic_launcher_background">{BG_HEX}</color>\n'
            '</resources>\n'
        )

    anydpi_dir = os.path.join(RES_DIR, "mipmap-anydpi-v26")
    os.makedirs(anydpi_dir, exist_ok=True)
    adaptive_xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/ic_launcher_background"/>\n'
        '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
        '</adaptive-icon>\n'
    )
    for xml_name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        with open(os.path.join(anydpi_dir, xml_name), "w", encoding="utf-8") as f:
            f.write(adaptive_xml)

    dark_adaptive_xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/ic_launcher_background"/>\n'
        '    <foreground android:drawable="@mipmap/ic_launcher_dark_foreground"/>\n'
        '</adaptive-icon>\n'
    )
    for xml_name in ("ic_launcher_dark.xml", "ic_launcher_dark_round.xml"):
        with open(os.path.join(anydpi_dir, xml_name), "w", encoding="utf-8") as f:
            f.write(dark_adaptive_xml)

    print("[Sakura Icons] SUCCESS: All APK & AAB adaptive + legacy icons updated!")


def verify_artifact(artifact_path):
    if not os.path.isfile(artifact_path):
        raise FileNotFoundError(f"Artifact not found: {artifact_path}")
    with zipfile.ZipFile(artifact_path, "r") as zf:
        names = zf.namelist()
        fg_hits = [n for n in names if "ic_launcher_foreground.png" in n]
        leg_hits = [n for n in names if "ic_launcher.png" in n]
        print(f"[Verify] {artifact_path}: {len(fg_hits)} foreground PNGs, {len(leg_hits)} launcher PNGs")
        if not fg_hits or not leg_hits:
            raise RuntimeError(f"ICON CHECK FAILED in {artifact_path}: missing Sakura launcher PNGs!")
        max_fg_size = max(zf.getinfo(n).file_size for n in fg_hits)
        print(f"[Verify] Largest ic_launcher_foreground.png = {max_fg_size} bytes")
        if max_fg_size < 4000:
            raise RuntimeError(f"ICON CHECK FAILED: foreground PNG too small ({max_fg_size} bytes)!")
    print(f"[Verify] PASS: {artifact_path} contains custom Sakura PNG icons!")


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--verify":
        verify_artifact(sys.argv[2])
    else:
        generate_icons()
