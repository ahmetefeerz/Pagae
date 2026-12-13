"""Install and enable the mcp-for-blender (ahujasid) add-on in Blender 5.3, from a source checkout that was read first.

Usage: python install_mcp_for_blender.py <path to mcp-for-blender/addon.py> [blender.exe]
The add-on file is copied under the name blender_mcp_ahujasid.py so it cannot clash with other add-ons named "addon".
"""
import subprocess
import sys

src = sys.argv[1]
blender = sys.argv[2] if len(sys.argv) > 2 else r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
expr = (
    "import bpy, shutil, os;"
    "d = bpy.utils.user_resource('SCRIPTS', path='addons', create=True);"
    f"shutil.copyfile(r'{src}', os.path.join(d, 'blender_mcp_ahujasid.py'));"
    "bpy.ops.preferences.addon_refresh();"
    "bpy.ops.preferences.addon_enable(module='blender_mcp_ahujasid');"
    "bpy.ops.wm.save_userpref();"
    "print('ENABLED', 'blender_mcp_ahujasid' in bpy.context.preferences.addons.keys(), d)"
)
out = subprocess.run([blender, "-b", "--factory-startup" if False else "-noaudio", "--python-expr", expr],
                     capture_output=True, text=True, encoding="utf-8", errors="replace")
print("\n".join(l for l in out.stdout.splitlines() if "ENABLED" in l or "Error" in l or "rror" in l))
print(out.stderr[-2000:])
