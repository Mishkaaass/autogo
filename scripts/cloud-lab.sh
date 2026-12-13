#!/usr/bin/env bash
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
python3 scripts/verify-cloud.py
case "${1:-verify}" in
  static) exit 0 ;;
  verify) ;;
  *) echo 'Usage: bash scripts/cloud-lab.sh {static|verify}' >&2; exit 2 ;;
esac
command -v terraform >/dev/null || { echo 'Terraform CLI >= 1.7 required. Install from https://developer.hashicorp.com/terraform/install' >&2; exit 1; }
source_dir="$PWD/infra/aws"
lab="$(mktemp -d)"
trap 'rm -rf -- "$lab"' EXIT
umask 077
mkdir -p "$lab/home" "$lab/work/tests"
for name in versions.tf.json network.tf.json database.tf.json runtime.tf.json outputs.tf.json; do
  cp -- "$source_dir/$name" "$lab/work/$name"
done
cp -- "$source_dir/tests/security.tftest.hcl" "$lab/work/tests/"
lock_args=()
if [[ -f "$source_dir/.terraform.lock.hcl" ]]; then
  cp -- "$source_dir/.terraform.lock.hcl" "$lab/work/"
  lock_args=(-lockfile=readonly)
fi
cat > "$lab/terraform.rc" <<'EOF'
provider_installation {
  direct {
    include = ["registry.terraform.io/hashicorp/aws"]
  }
}
EOF
# Clear inherited credentials, TF_VAR_*, AWS profiles, CLI config and backend state.
# Only provider installation contacts the Terraform registry. Every test uses mock AWS.
run_tf() {
  env -i PATH="$PATH" HOME="$lab/home" TF_CLI_CONFIG_FILE="$lab/terraform.rc" \
    TF_IN_AUTOMATION=1 CHECKPOINT_DISABLE=1 AWS_EC2_METADATA_DISABLED=true \
    terraform -chdir="$lab/work" "$@"
}
echo '=== Terraform version ==='
run_tf version
echo '=== Install the provider; no backend or AWS account ==='
run_tf init -backend=false -input=false -no-color "${lock_args[@]}"
echo '=== Validate real provider schema ==='
run_tf validate -no-color
echo '=== Mock-only AWS tests (plan commands, no AWS resources) ==='
run_tf test -no-color -filter=tests/security.tftest.hcl
python3 - "$lab/work/.terraform.lock.hcl" "$source_dir/.terraform.lock.hcl" <<'PY'
import sys
from pathlib import Path
src,dst=map(Path,sys.argv[1:])
if dst.is_symlink(): raise SystemExit('Unsafe lockfile symlink')
data=src.read_bytes()
try:
    with dst.open('xb') as f: f.write(data)
except FileExistsError:
    if dst.read_bytes()!=data: raise SystemExit('Existing lockfile differs; not overwritten')
print('PASS: Provider lockfile retained for repeatable runs')
PY
echo 'PASS: Offline-policy, provider-schema and mocked infrastructure tests. No AWS resources created.'
