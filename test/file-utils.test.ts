import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import {
  fileExists,
  readFile,
  writeFile,
  readJsonFile,
  writeJsonFile,
  getPackageNameFromImport,
  isBuiltinModule,
  findFiles
} from '../src/utils/file-utils';

describe('file-utils', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ghost-detector-test-'));

  afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('fileExists', () => {
    it('should return true for existing files', () => {
      const testFile = path.join(tempDir, 'exists.txt');
      fs.writeFileSync(testFile, 'test');
      expect(fileExists(testFile)).toBe(true);
    });

    it('should return false for non-existing files', () => {
      expect(fileExists(path.join(tempDir, 'nonexistent.txt'))).toBe(false);
    });
  });

  describe('readFile / writeFile', () => {
    it('should write and read files correctly', () => {
      const testFile = path.join(tempDir, 'readwrite.txt');
      const content = 'Hello, World!';
      
      writeFile(testFile, content);
      expect(readFile(testFile)).toBe(content);
    });

    it('should create directories if needed', () => {
      const nestedFile = path.join(tempDir, 'nested', 'dir', 'file.txt');
      const content = 'nested content';
      
      writeFile(nestedFile, content);
      expect(readFile(nestedFile)).toBe(content);
    });
  });

  describe('readJsonFile / writeJsonFile', () => {
    it('should write and read JSON correctly', () => {
      const testFile = path.join(tempDir, 'test.json');
      const data = { name: 'test', value: 123 };
      
      writeJsonFile(testFile, data);
      expect(readJsonFile(testFile)).toEqual(data);
    });
  });

  describe('getPackageNameFromImport', () => {
    it('should extract package names from imports', () => {
      expect(getPackageNameFromImport('lodash')).toBe('lodash');
      expect(getPackageNameFromImport('@types/node')).toBe('@types/node');
      expect(getPackageNameFromImport('react-dom')).toBe('react-dom');
      expect(getPackageNameFromImport('lodash/array')).toBe('lodash');
      expect(getPackageNameFromImport('@babel/core/lib')).toBe('@babel/core');
    });

    it('should return null for relative imports', () => {
      expect(getPackageNameFromImport('./utils')).toBeNull();
      expect(getPackageNameFromImport('../config')).toBeNull();
      expect(getPackageNameFromImport('/absolute/path')).toBeNull();
    });

    it('should return null for empty strings', () => {
      expect(getPackageNameFromImport('')).toBeNull();
    });
  });

  describe('isBuiltinModule', () => {
    it('should return true for Node.js builtins', () => {
      expect(isBuiltinModule('fs')).toBe(true);
      expect(isBuiltinModule('path')).toBe(true);
      expect(isBuiltinModule('http')).toBe(true);
      expect(isBuiltinModule('node:fs')).toBe(true);
    });

    it('should return true for Python builtins', () => {
      expect(isBuiltinModule('os')).toBe(true);
      expect(isBuiltinModule('sys')).toBe(true);
      expect(isBuiltinModule('json')).toBe(true);
    });

    it('should return false for third-party packages', () => {
      expect(isBuiltinModule('lodash')).toBe(false);
      expect(isBuiltinModule('requests')).toBe(false);
      expect(isBuiltinModule('react')).toBe(false);
    });
  });

  describe('findFiles', () => {
    beforeEach(() => {
      const testDir = path.join(tempDir, 'findfiles');
      if (fs.existsSync(testDir)) {
        fs.rmSync(testDir, { recursive: true, force: true });
      }
      fs.mkdirSync(testDir, { recursive: true });
      
      fs.writeFileSync(path.join(testDir, 'file1.js'), '');
      fs.writeFileSync(path.join(testDir, 'file2.ts'), '');
      fs.writeFileSync(path.join(testDir, 'file3.py'), '');
      
      const nestedDir = path.join(testDir, 'nested');
      fs.mkdirSync(nestedDir);
      fs.writeFileSync(path.join(nestedDir, 'file4.js'), '');
      
      const nodeModulesDir = path.join(testDir, 'node_modules');
      fs.mkdirSync(nodeModulesDir);
      fs.writeFileSync(path.join(nodeModulesDir, 'skip.js'), '');
    });

    it('should find JavaScript files', async () => {
      const files = await findFiles(['**/*.js'], path.join(tempDir, 'findfiles'));
      expect(files.length).toBe(2);
      expect(files.every(f => f.endsWith('.js'))).toBe(true);
    });

    it('should find TypeScript files', async () => {
      const files = await findFiles(['**/*.ts'], path.join(tempDir, 'findfiles'));
      expect(files.length).toBe(1);
      expect(files[0].endsWith('.ts')).toBe(true);
    });

    it('should exclude node_modules by default', async () => {
      const files = await findFiles(['**/*.js'], path.join(tempDir, 'findfiles'));
      expect(files.every(f => !f.includes('node_modules'))).toBe(true);
    });
  });
});
