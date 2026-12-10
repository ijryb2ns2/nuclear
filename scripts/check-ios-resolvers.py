#!/usr/bin/env python3
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import urllib.error
import urllib.request


def probe(instance):
    request = urllib.request.Request(
        f'{instance}/search?q=Beethoven&filter=videos',
        headers={'Accept': 'application/json', 'User-Agent': 'Nuclear-resolver-check'},
    )
    try:
        with urllib.request.urlopen(request, timeout=6) as response:
            data = json.loads(response.read(1024 * 1024))
        items = data.get('items') if isinstance(data, dict) else None
        healthy = isinstance(items, list) and any(
            isinstance(item, dict) and item.get('url') and item.get('title')
            for item in items
        )
        return {'instance': instance, 'search_available': healthy,
                'result': 'search returned videos' if healthy else 'no valid search results'}
    except urllib.error.HTTPError as error:
        return {'instance': instance, 'search_available': False, 'result': f'HTTP {error.code}'}
    except Exception as error:
        return {'instance': instance, 'search_available': False, 'result': type(error).__name__}


def main():
    root = Path(__file__).resolve().parents[1]
    instances = json.loads((root / 'packages/player/src/services/remoteStreamInstances.json').read_text())
    with ThreadPoolExecutor(max_workers=len(instances)) as executor:
        results = list(executor.map(probe, instances))
    (root / 'ios-resolvers.json').write_text(json.dumps(results, indent=2) + '\n')
    rows = []
    for result in results:
        level = 'notice' if result['search_available'] else 'warning'
        print(f'::{level} title=Public resolver check::{result["instance"]}: {result["result"]}')
        rows.append(f'| {result["instance"]} | {result["result"]} |')
    note = (
        '### Public YouTube resolver check\n\n'
        'This is a live search check from the GitHub runner, not an iPhone playback test. '
        'A successful search does not guarantee audio extraction or playback.\n\n'
        '| Piped API | Result |\n| --- | --- |\n' + '\n'.join(rows) + '\n'
    )
    if not any(result['search_available'] for result in results):
        warning = 'All built-in public resolvers failed the live search check. An available trusted Piped API is required for mobile YouTube playback; rebuilding alone cannot restore these services.'
        print(f'::warning title=Mobile YouTube unavailable::{warning}')
        note += '\n**' + warning + '**\n'
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as target:
            target.write(note)


if __name__ == '__main__':
    main()
