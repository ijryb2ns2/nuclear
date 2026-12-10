import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
import urllib.error

spec = importlib.util.spec_from_file_location('check_ios_resolvers', Path(__file__).parents[1] / 'check-ios-resolvers.py')
resolver_check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(resolver_check)


class ResolverCheckTests(unittest.TestCase):
    def test_accepts_search_results(self):
        body = json.dumps({'items': [{'url': '/watch?v=abcdefghijk', 'title': 'Test'}]}).encode()
        with patch('urllib.request.urlopen', return_value=io.BytesIO(body)) as request:
            result = resolver_check.probe('https://resolver.example')
        self.assertTrue(result['search_available'])
        self.assertEqual(request.call_args.kwargs['timeout'], 6)

    def test_does_not_confuse_empty_search_with_working_playback(self):
        with patch('urllib.request.urlopen', return_value=io.BytesIO(b'{"items":[]}')):
            result = resolver_check.probe('https://resolver.example')
        self.assertFalse(result['search_available'])

    def test_reports_http_failure(self):
        error = urllib.error.HTTPError('https://resolver.example', 503, 'Unavailable', {}, None)
        with patch('urllib.request.urlopen', side_effect=error):
            result = resolver_check.probe('https://resolver.example')
        self.assertEqual(result['result'], 'HTTP 503')

    def test_reports_html_instead_of_api_json(self):
        with patch('urllib.request.urlopen', return_value=io.BytesIO(b'<html>Blocked</html>')):
            result = resolver_check.probe('https://resolver.example')
        self.assertFalse(result['search_available'])
        self.assertEqual(result['result'], 'JSONDecodeError')


if __name__ == '__main__':
    unittest.main()
