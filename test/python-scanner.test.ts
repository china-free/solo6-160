import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { PythonScanner } from '../src/scanners/python-scanner';

describe('PythonScanner', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ghost-detector-python-test-'));
  const scanner = new PythonScanner();

  afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('should detect import statements', () => {
    const testFile = path.join(tempDir, 'imports.py');
    const content = `
import os
import sys
import requests
import numpy as np
import pandas as pd
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('requests');
    expect(packageNames).toContain('numpy');
    expect(packageNames).toContain('pandas');
    expect(packageNames).not.toContain('os');
    expect(packageNames).not.toContain('sys');
  });

  it('should detect from-import statements', () => {
    const testFile = path.join(tempDir, 'from-imports.py');
    const content = `
from os import path
from sys import exit
from flask import Flask, request
from sklearn.ensemble import RandomForestClassifier
from .local import helper
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('flask');
    expect(packageNames).toContain('sklearn');
    expect(packageNames).not.toContain('os');
    expect(packageNames).not.toContain('sys');
  });

  it('should detect relative imports correctly', () => {
    const testFile = path.join(tempDir, 'relative-imports.py');
    const content = `
from . import module
from .. import parent
from ... import grandparent
from requests import get
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('requests');
    expect(packageNames.length).toBe(1);
  });

  it('should exclude built-in modules', () => {
    const testFile = path.join(tempDir, 'builtins.py');
    const content = `
import os
import sys
import json
import math
import datetime
import requests
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('requests');
    expect(packageNames).not.toContain('os');
    expect(packageNames).not.toContain('sys');
    expect(packageNames).not.toContain('json');
    expect(packageNames).not.toContain('math');
    expect(packageNames).not.toContain('datetime');
  });

  it('should include line numbers in locations', () => {
    const testFile = path.join(tempDir, 'locations.py');
    const content = `
import os

import requests

import pandas
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const requestsImport = imports.find(i => i.packageName === 'requests');
    const pandasImport = imports.find(i => i.packageName === 'pandas');

    expect(requestsImport).toBeDefined();
    expect(requestsImport?.location).toMatch(/locations\.py:4$/);
    
    expect(pandasImport).toBeDefined();
    expect(pandasImport?.location).toMatch(/locations\.py:6$/);
  });

  it('should handle complex imports', () => {
    const testFile = path.join(tempDir, 'complex.py');
    const content = `
# Standard library
import os
import sys
from collections import defaultdict

# Third-party
import numpy as np
import pandas as pd
from flask import (
    Flask,
    request,
    jsonify,
    render_template
)
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Local
from .config import Config
from ..utils import helper
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('numpy');
    expect(packageNames).toContain('pandas');
    expect(packageNames).toContain('flask');
    expect(packageNames).toContain('sqlalchemy');
    expect(packageNames).not.toContain('os');
    expect(packageNames).not.toContain('sys');
    expect(packageNames).not.toContain('collections');
    expect(packageNames).not.toContain('config');
    expect(packageNames).not.toContain('utils');
    expect(new Set(packageNames).size).toBe(4);
  });
});
