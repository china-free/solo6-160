import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { JsTsScanner } from '../src/scanners/jsts-scanner';

describe('JsTsScanner', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ghost-detector-jsts-test-'));
  const scanner = new JsTsScanner();

  afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('should detect ES6 imports', () => {
    const testFile = path.join(tempDir, 'es6-imports.js');
    const content = `
import React from 'react';
import { useState } from 'react';
import * as lodash from 'lodash';
import { Component } from 'react-dom';
import './local-module';
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('react');
    expect(packageNames).toContain('lodash');
    expect(packageNames).toContain('react-dom');
    expect(packageNames).not.toContain('./local-module');
    expect(new Set(packageNames).size).toBe(3);
  });

  it('should detect require calls', () => {
    const testFile = path.join(tempDir, 'require.js');
    const content = `
const fs = require('fs');
const lodash = require('lodash');
const express = require('express');
const local = require('./local');
const { join } = require('path');
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('lodash');
    expect(packageNames).toContain('express');
    expect(packageNames).not.toContain('fs');
    expect(packageNames).not.toContain('path');
    expect(packageNames).not.toContain('./local');
  });

  it('should detect dynamic imports', () => {
    const testFile = path.join(tempDir, 'dynamic-import.js');
    const content = `
async function loadModule() {
  const module = await import('lodash');
  return module;
}

const dynamicLoad = () => import('@babel/core');
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('lodash');
    expect(packageNames).toContain('@babel/core');
  });

  it('should detect TypeScript imports', () => {
    const testFile = path.join(tempDir, 'ts-imports.ts');
    const content = `
import * as React from 'react';
import { FC } from 'react';
import type { User } from '@types/node';
import axios from 'axios';
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('react');
    expect(packageNames).toContain('axios');
  });

  it('should detect re-exports', () => {
    const testFile = path.join(tempDir, 're-export.js');
    const content = `
export { default } from 'lodash';
export * from 'react';
export { useState } from 'react';
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('lodash');
    expect(packageNames).toContain('react');
  });

  it('should detect scoped packages', () => {
    const testFile = path.join(tempDir, 'scoped.js');
    const content = `
import core from '@babel/core';
import types from '@types/react';
import test from '@angular/core';
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('@babel/core');
    expect(packageNames).toContain('@types/react');
    expect(packageNames).toContain('@angular/core');
  });

  it('should include file locations', () => {
    const testFile = path.join(tempDir, 'locations.js');
    const content = `\n\n\nimport lodash from 'lodash';`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    
    expect(imports.length).toBe(1);
    expect(imports[0].location).toMatch(/locations\.js:4$/);
  });

  it('should exclude built-in modules', () => {
    const testFile = path.join(tempDir, 'builtin.js');
    const content = `
import * as fs from 'fs';
import { join } from 'path';
import http from 'http';
import lodash from 'lodash';
`;
    fs.writeFileSync(testFile, content);

    const imports = scanner.scanFile(testFile);
    const packageNames = imports.map(i => i.packageName);

    expect(packageNames).toContain('lodash');
    expect(packageNames).not.toContain('fs');
    expect(packageNames).not.toContain('path');
    expect(packageNames).not.toContain('http');
  });
});
