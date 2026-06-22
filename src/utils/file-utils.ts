import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';

export function fileExists(filePath: string): boolean {
  try {
    return fs.existsSync(filePath);
  } catch {
    return false;
  }
}

export function readFile(filePath: string, encoding: BufferEncoding = 'utf-8'): string {
  return fs.readFileSync(filePath, encoding);
}

export function writeFile(filePath: string, content: string, encoding: BufferEncoding = 'utf-8'): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, content, encoding);
}

export function readJsonFile<T = any>(filePath: string): T {
  const content = readFile(filePath);
  return JSON.parse(content);
}

export function writeJsonFile(filePath: string, data: any, pretty: boolean = true): void {
  const content = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
  writeFile(filePath, content);
}

export async function findFiles(
  patterns: string[],
  cwd: string,
  ignorePatterns: string[] = []
): Promise<string[]> {
  const files: string[] = [];
  
  for (const pattern of patterns) {
    const matches = await glob(pattern, {
      cwd,
      nodir: true,
      absolute: true,
      ignore: [
        '**/node_modules/**',
        '**/dist/**',
        '**/build/**',
        '**/.git/**',
        '**/__pycache__/**',
        '**/*.pyc',
        ...ignorePatterns
      ]
    });
    files.push(...matches);
  }
  
  return [...new Set(files)];
}

export function isInsideDirectory(filePath: string, directory: string): boolean {
  const relative = path.relative(directory, filePath);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}

export function getPackageNameFromImport(importPath: string): string | null {
  if (!importPath) return null;
  
  if (importPath.startsWith('.') || importPath.startsWith('/')) {
    return null;
  }
  
  if (importPath.includes('/')) {
    const parts = importPath.split('/');
    
    if (importPath.startsWith('@')) {
      if (parts.length >= 2) {
        return `${parts[0]}/${parts[1]}`;
      }
      return null;
    }
    
    return parts[0];
  }
  
  if (importPath.includes('.')) {
    const parts = importPath.split('.');
    return parts[0];
  }
  
  return importPath;
}

export function isBuiltinModule(moduleName: string): boolean {
  const nodeBuiltins = new Set([
    'assert', 'buffer', 'child_process', 'cluster', 'console', 'constants',
    'crypto', 'dgram', 'dns', 'domain', 'events', 'fs', 'http', 'https',
    'module', 'net', 'os', 'path', 'process', 'punycode', 'querystring',
    'readline', 'repl', 'stream', 'string_decoder', 'timers', 'tls', 'tty',
    'url', 'util', 'vm', 'zlib',
    
    'assert/strict', 'buffer/', 'child_process/', 'crypto/', 'dns/',
    'events/', 'fs/', 'http/', 'https/', 'net/', 'os/', 'path/',
    'stream/', 'timers/', 'tls/', 'url/', 'util/', 'worker_threads',
    'perf_hooks', 'async_hooks', 'node:assert', 'node:buffer',
    'node:child_process', 'node:cluster', 'node:crypto', 'node:dgram',
    'node:dns', 'node:events', 'node:fs', 'node:http', 'node:https',
    'node:net', 'node:os', 'node:path', 'node:process', 'node:querystring',
    'node:stream', 'node:timers', 'node:tls', 'node:url', 'node:util',
    'node:v8', 'node:vm', 'node:zlib'
  ]);
  
  const pythonBuiltins = new Set([
    'abc', 'aifc', 'argparse', 'array', 'ast', 'asynchat', 'asyncio',
    'asyncore', 'atexit', 'audioop', 'base64', 'bdb', 'binascii',
    'binhex', 'bisect', 'builtins', 'bz2', 'calendar', 'cgi', 'cgitb',
    'chunk', 'cmath', 'cmd', 'code', 'codecs', 'codeop', 'collections',
    'colorsys', 'compileall', 'concurrent', 'configparser', 'contextlib',
    'contextvars', 'copy', 'copyreg', 'cProfile', 'crypt', 'csv',
    'ctypes', 'curses', 'dataclasses', 'datetime', 'dbm', 'decimal',
    'difflib', 'dis', 'distutils', 'doctest', 'email', 'encodings',
    'ensurepip', 'enum', 'errno', 'faulthandler', 'fcntl', 'filecmp',
    'fileinput', 'fnmatch', 'formatter', 'fractions', 'ftplib',
    'functools', 'gc', 'getopt', 'getpass', 'gettext', 'glob', 'graphlib',
    'grp', 'gzip', 'hashlib', 'heapq', 'hmac', 'html', 'http', 'imaplib',
    'imghdr', 'importlib', 'imp', 'inspect', 'io', 'ipaddress', 'itertools',
    'json', 'keyword', 'lib2to3', 'linecache', 'locale', 'logging', 'lzma',
    'mailbox', 'mailcap', 'marshal', 'math', 'mimetypes', 'mmap', 'modulefinder',
    'msilib', 'multiprocessing', 'netrc', 'nis', 'nntplib', 'ntpath',
    'numbers', 'operator', 'optparse', 'os', 'ossaudiodev', 'pathlib',
    'pdb', 'pickle', 'pickletools', 'pipes', 'pkgutil', 'platform',
    'plistlib', 'poplib', 'posix', 'posixpath', 'pprint', 'profile',
    'pstats', 'pty', 'pwd', 'py_compile', 'pyclbr', 'pydoc', 'queue',
    'quopri', 'random', 're', 'readline', 'reprlib', 'resource', 'rlcompleter',
    'runpy', 'sched', 'secrets', 'select', 'selectors', 'shelve', 'shlex',
    'shutil', 'signal', 'site', 'smtpd', 'smtplib', 'sndhdr', 'socket',
    'socketserver', 'spwd', 'sqlite3', 'ssl', 'stat', 'statistics', 'string',
    'stringprep', 'struct', 'subprocess', 'sunau', 'symbol', 'symtable',
    'sys', 'sysconfig', 'syslog', 'tabnanny', 'tarfile', 'telnetlib',
    'tempfile', 'termios', 'test', 'textwrap', 'threading', 'time',
    'timeit', 'tkinter', 'token', 'tokenize', 'trace', 'traceback',
    'tracemalloc', 'tty', 'turtle', 'turtledemo', 'types', 'typing',
    'unicodedata', 'unittest', 'urllib', 'uu', 'uuid', 'venv', 'warnings',
    'wave', 'weakref', 'webbrowser', 'winreg', 'winsound', 'wsgiref',
    'xdrlib', 'xml', 'xmlrpc', 'zipapp', 'zipfile', 'zipimport', 'zlib'
  ]);
  
  return nodeBuiltins.has(moduleName) || 
         nodeBuiltins.has(`node:${moduleName}`) ||
         pythonBuiltins.has(moduleName);
}
