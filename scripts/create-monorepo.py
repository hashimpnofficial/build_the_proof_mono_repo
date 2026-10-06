#!/usr/bin/env python3
"""Copy this workspace into a NEW monorepo, retaining each app's HEAD history.

Original repositories and working trees are never modified. Run again only with
a new destination; existing destinations are deliberately refused.
"""
import argparse
import shutil
import subprocess
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parents[1]
APPS = ('backend', 'public', 'proof-builder', 'company')
SKIP_DIRECTORIES = {'.git', 'node_modules', '.next', 'dist', 'coverage', '.cache', '__pycache__', '.storage', '.backups', '.playwright-mcp', '.agents', '.claude', '.codex', '.aws'}
SKIP_FILES = {'backend.env', 'postgres.env', 'release.env', 'production-config.json', 'production-audit.json'}


def excluded(relative):
    if len(relative.parts) >= 3 and relative.parts[0] in APPS and relative.parts[1:3] == ('.github', 'workflows'):
        return True
    if any(part in SKIP_DIRECTORIES for part in relative.parts):
        return True
    if relative.parts[:3] == ('prisma', 'demo', '.state') or '.state' in relative.parts:
        return True
    name = relative.name
    if name == '.env' or name.startswith('.env.'):
        return not name.endswith('.example')
    return name in SKIP_FILES or name.endswith(('.log', '.pyc', '.tsbuildinfo', '.key', '.pem', '.dump', '.age', '.age.sha256'))


def git(directory, *arguments, capture=False):
    command = ['git', '-c', f'safe.directory={directory.as_posix()}', '-c', f'core.excludesFile={(directory / ".git/info/exclude").as_posix()}',
               '-c', 'user.name=BuildTheProof Monorepo Import', '-c', 'user.email=monorepo-import@buildtheproof.in', '-C', str(directory), *arguments]
    return subprocess.run(command, check=True, stdout=subprocess.PIPE if capture else None, text=True, encoding='utf-8').stdout


def copy_tree(source, target, destination):
    for item in source.iterdir():
        if item.resolve() == destination or item.name.startswith('buildtheproof-monorepo') or excluded(item.relative_to(WORKSPACE)):
            continue
        if item.is_symlink():
            raise RuntimeError(f'Review symlink before importing: {item.relative_to(WORKSPACE)}')
        output = target / item.name
        if item.is_dir():
            output.mkdir(exist_ok=True)
            copy_tree(item, output, destination)
        elif item.is_file():
            shutil.copy2(item, output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--destination', default='buildtheproof-monorepo')
    arguments = parser.parse_args()
    destination = (WORKSPACE / arguments.destination).resolve()
    if destination == WORKSPACE or WORKSPACE not in destination.parents:
        raise SystemExit('Destination must be a new directory inside this workspace.')
    if destination.exists():
        raise SystemExit('Destination already exists. Choose a new directory; nothing was overwritten.')
    # Do not import known secret files from Git history. This filename check is
    # a guard, not a substitute for the repository secret scan before publishing.
    for app in APPS:
        source = WORKSPACE / app
        history = git(source, 'log', '--format=%H', 'HEAD', '--', '.env', '.env.local', '.env.production', '.env.demo', capture=True)
        if history.strip():
            raise SystemExit(f'{app} history includes environment secrets. Review/sanitize history before publishing a monorepo.')
    destination.mkdir()
    git(destination, 'init', '-b', 'main')
    git(destination, 'commit', '--allow-empty', '-m', 'Initialize BuildTheProof monorepo')
    for app in APPS:
        source = WORKSPACE / app
        git(destination, 'fetch', '--no-tags', str(source), 'HEAD')
        git(destination, 'merge', '--allow-unrelated-histories', '--no-commit', '--strategy=ours', 'FETCH_HEAD')
        git(destination, 'read-tree', '--prefix=' + app + '/', '-u', 'FETCH_HEAD')
        git(destination, 'commit', '-m', 'Import ' + app + ' history')
        # A working-tree deletion must remain deleted in the monorepo snapshot.
        tracked = git(source, 'ls-files', '-z', capture=True).split('\0')
        for name in filter(None, tracked):
            relative = Path(name)
            output = destination / app / relative
            if destination not in output.resolve().parents:
                raise RuntimeError('Tracked path escapes the destination')
            if not (source / relative).exists() or excluded(relative):
                if output.is_file() or output.is_symlink():
                    output.unlink()
    copy_tree(WORKSPACE, destination, destination)
    # Nested standalone workflows are retained in history; root CI owns checks.
    for app in APPS:
        nested = destination / app / '.github' / 'workflows'
        if nested.exists():
            for file in nested.iterdir():
                if file.is_file():
                    file.unlink()
    git(destination, 'add', '--all')
    git(destination, 'commit', '-m', 'Import current working code and AWS production deployment')
    for app in APPS:
        original = git(WORKSPACE / app, 'rev-parse', 'HEAD', capture=True).strip()
        git(destination, 'merge-base', '--is-ancestor', original, 'HEAD')
    if git(destination, 'status', '--porcelain', capture=True).strip():
        raise RuntimeError('Imported monorepo has unexpected uncommitted changes')
    print(f'Monorepo ready: {destination}')
    print('Original repositories are unchanged. Set your Git identity/remote and review before pushing.')


if __name__ == '__main__':
    main()
