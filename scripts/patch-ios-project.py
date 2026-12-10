import sys
import os
import re

if len(sys.argv) < 2:
    print("Usage: python3 patch-ios-project.py <path-to-pbxproj>")
    sys.exit(0)

path = sys.argv[1]
if not os.path.exists(path):
    print(f"File not found: {path}")
    sys.exit(0)

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# Switch from automatic signing to manual unsigned build
c = c.replace("CODE_SIGN_STYLE = Automatic;", "CODE_SIGN_STYLE = Manual;")
c = re.sub(r'DEVELOPMENT_TEAM\s*=\s*[^;]+;', 'DEVELOPMENT_TEAM = "";', c)
c = re.sub(r'CODE_SIGN_IDENTITY\s*=\s*[^;]+;', 'CODE_SIGN_IDENTITY = "";', c)
c = re.sub(r'PROVISIONING_PROFILE_SPECIFIER\s*=\s*[^;]+;', 'PROVISIONING_PROFILE_SPECIFIER = "";', c)

# Add CODE_SIGNING_ALLOWED and CODE_SIGNING_REQUIRED to all buildSettings
c = c.replace("buildSettings = {", "buildSettings = {\n\t\t\t\tCODE_SIGNING_ALLOWED = NO;\n\t\t\t\tCODE_SIGNING_REQUIRED = NO;\n\t\t\t\tCODE_SIGN_IDENTITY = \"\";")

# Bypass the PhaseScriptExecution "Build Rust Code" phase since Rust core is pre-compiled
lines = c.splitlines()
new_lines = []
skip = False
for line in lines:
    if "/* Build Rust Code */" in line:
        skip = True
    if skip and line.strip().startswith("shellScript ="):
        new_lines.append("\t\t\tshellScript = \"echo 'Skipping inline Rust build, already compiled'; exit 0;\";")
        skip = False
    elif "xcode-script" in line:
        new_lines.append("\t\t\tshellScript = \"echo 'Skipping inline Rust build, already compiled'; exit 0;\";")
    else:
        new_lines.append(line)

c = "\n".join(new_lines)

with open(path, "w", encoding="utf-8") as f:
    f.write(c)

print(f"Successfully patched {path} for unsigned CI build.")
