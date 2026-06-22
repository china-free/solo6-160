const Module = require('module');
const path = require('path');
const fs = require('fs');

const originalRequire = Module.prototype.require;
const originalResolveFilename = Module._resolveFilename;

const loadedModules = new Set();
const traceFile = process.env.GHOST_DETECTOR_TRACE_FILE;
const projectRoot = process.env.GHOST_DETECTOR_PROJECT_ROOT;
const excludeNodeModules = process.env.GHOST_DETECTOR_EXCLUDE_NODE_MODULES !== 'false';

function getPackageName(request) {
  if (!request) return null;
  
  if (request.startsWith('.') || request.startsWith('/')) {
    return null;
  }
  
  const parts = request.split('/');
  
  if (request.startsWith('@')) {
    if (parts.length >= 2) {
      return `${parts[0]}/${parts[1]}`;
    }
    return null;
  }
  
  return parts[0];
}

function isBuiltinModule(moduleName) {
  return process.binding('natives').hasOwnProperty(moduleName) || 
         moduleName.startsWith('node:');
}

function isInProject(filePath) {
  if (!projectRoot) return true;
  const relative = path.relative(projectRoot, filePath);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}

function isNodeModule(filePath) {
  return filePath.includes('node_modules');
}

function shouldTrack(request, filePath) {
  const pkgName = getPackageName(request);
  if (!pkgName) return false;
  if (isBuiltinModule(pkgName)) return false;
  if (excludeNodeModules && filePath && isNodeModule(filePath) && !isInProject(filePath)) {
    return false;
  }
  return true;
}

function saveTrace() {
  if (traceFile) {
    try {
      const data = {
        loadedModules: Array.from(loadedModules),
        timestamp: Date.now(),
        projectRoot
      };
      fs.writeFileSync(traceFile, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save trace file:', err.message);
    }
  }
}

Module._resolveFilename = function(request, parent, isMain, options) {
  const filename = originalResolveFilename.call(this, request, parent, isMain, options);
  
  if (shouldTrack(request, filename)) {
    const pkgName = getPackageName(request);
    if (pkgName) {
      loadedModules.add(pkgName);
    }
  }
  
  return filename;
};

Module.prototype.require = function(request) {
  const result = originalRequire.call(this, request);
  
  if (shouldTrack(request, this.filename)) {
    const pkgName = getPackageName(request);
    if (pkgName) {
      loadedModules.add(pkgName);
    }
  }
  
  return result;
};

process.on('exit', saveTrace);
process.on('SIGINT', () => {
  saveTrace();
  process.exit(130);
});
process.on('SIGTERM', () => {
  saveTrace();
  process.exit(143);
});
process.on('uncaughtException', (err) => {
  saveTrace();
  console.error(err);
  process.exit(1);
});
