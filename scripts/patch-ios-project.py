import sys
import os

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
c = c.replace('DEVELOPMENT_TEAM = "";', "DEVELOPMENT_TEAM = 0000000000;")
c = c.replace('CODE_SIGN_IDENTITY = "iPhone Developer";', 'CODE_SIGN_IDENTITY = "";')
c = c.replace("buildSettings = {", "buildSettings = {\n\t\t\t\tCODE_SIGNING_ALLOWED = NO;\n\t\t\t\tCODE_SIGNING_REQUIRED = NO;")

with open(path, "w", encoding="utf-8") as f:
    f.write(c)

print(f"Successfully patched {path} for unsigned CI build.")
