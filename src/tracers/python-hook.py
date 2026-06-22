import sys
import os
import json
import importlib
import builtins
from importlib.abc import MetaPathFinder, Loader
from importlib.machinery import PathFinder

TRACE_FILE = os.environ.get('GHOST_DETECTOR_TRACE_FILE')
PROJECT_ROOT = os.environ.get('GHOST_DETECTOR_PROJECT_ROOT', '')
EXCLUDE_SITE_PACKAGES = os.environ.get('GHOST_DETECTOR_EXCLUDE_SITE_PACKAGES', 'true').lower() != 'false'

loaded_modules = set()

def get_package_name(module_name):
    if not module_name:
        return None
    
    parts = module_name.split('.')
    return parts[0]

def is_builtin_module(module_name):
    return module_name in sys.builtin_module_names

def is_in_project(file_path):
    if not PROJECT_ROOT or not file_path:
        return True
    try:
        relative = os.path.relpath(file_path, PROJECT_ROOT)
        return not relative.startswith('..') and not os.path.isabs(relative)
    except ValueError:
        return True

def is_site_package(file_path):
    if not file_path:
        return False
    return 'site-packages' in file_path or 'dist-packages' in file_path

def should_track(module_name, file_path):
    pkg_name = get_package_name(module_name)
    if not pkg_name:
        return False
    if is_builtin_module(pkg_name):
        return False
    if EXCLUDE_SITE_PACKAGES and file_path and is_site_package(file_path) and not is_in_project(file_path):
        return False
    return True

def save_trace():
    if TRACE_FILE:
        try:
            data = {
                'loadedModules': list(loaded_modules),
                'timestamp': __import__('time').time() * 1000,
                'projectRoot': PROJECT_ROOT
            }
            with open(TRACE_FILE, 'w') as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            sys.stderr.write(f'Failed to save trace file: {e}\n')

class GhostDetectorFinder(MetaPathFinder):
    def find_spec(self, fullname, path, target=None):
        spec = PathFinder.find_spec(fullname, path, target)
        
        if spec is not None:
            file_path = spec.origin
            if should_track(fullname, file_path):
                pkg_name = get_package_name(fullname)
                if pkg_name:
                    loaded_modules.add(pkg_name)
        
        return spec

original_import = builtins.__import__

def traced_import(name, globals=None, locals=None, fromlist=(), level=0):
    result = original_import(name, globals, locals, fromlist, level)
    
    if level == 0:
        module_name = name
        if fromlist:
            module_name = name
        pkg_name = get_package_name(module_name)
        if pkg_name and not is_builtin_module(pkg_name):
            file_path = getattr(result, '__file__', None)
            if should_track(module_name, file_path):
                loaded_modules.add(pkg_name)
    
    return result

builtins.__import__ = traced_import

sys.meta_path.insert(0, GhostDetectorFinder())

import atexit
atexit.register(save_trace)

import signal
def handle_signal(signum, frame):
    save_trace()
    sys.exit(128 + signum)

signal.signal(signal.SIGINT, handle_signal)
signal.signal(signal.SIGTERM, handle_signal)
