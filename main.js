const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const fs = require('fs')
const { spawn } = require('child_process')

const PDFTOPPM = path.join(
  __dirname, 'poppler', 'poppler-26.02.0', 'Library', 'bin', 'pdftoppm.exe'
)

function createWindow() {
  const win = new BrowserWindow({
    width: 860,
    height: 680,
    minWidth: 640,
    minHeight: 500,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    title: 'PDF Converter',
    backgroundColor: '#1a1a2e',
  })

  win.loadFile(path.join(__dirname, 'dist', 'index.html'))
  win.setMenuBarVisibility(false)
}

app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('open-folder-dialog', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select Output Folder',
    properties: ['openDirectory', 'createDirectory'],
  })
  return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('open-file-dialog', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select PDF Files',
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
    properties: ['openFile', 'multiSelections'],
  })
  return result.canceled ? [] : result.filePaths
})

ipcMain.handle('convert-pdf', async (event, { filePath, format, outputDir }) => {
  return new Promise((resolve, reject) => {
    const dir = outputDir || path.dirname(filePath)
    const name = path.basename(filePath, '.pdf')
    const outputPrefix = path.join(dir, name)

    const FORMAT_FLAGS = {
      png: '-png',
      jpg: '-jpeg',
      jpegcmyk: '-jpegcmyk',
      tiff: '-tiff',
      mono: '-mono',
      gray: '-gray',
      ppm: null,
    }
    const formatFlag = Object.prototype.hasOwnProperty.call(FORMAT_FLAGS, format)
      ? FORMAT_FLAGS[format]
      : '-png'
    const spawnArgs = formatFlag
      ? [formatFlag, filePath, outputPrefix]
      : [filePath, outputPrefix]

    const proc = spawn(PDFTOPPM, spawnArgs)

    let stderr = ''
    proc.stderr.on('data', (d) => { stderr += d.toString() })

    proc.on('close', (code) => {
      if (code === 0) {
        const EXT_MAP = {
          png: 'png', jpg: 'jpg', jpegcmyk: 'jpg',
          tiff: 'tif', mono: 'pbm', gray: 'pgm', ppm: 'ppm',
        }
        const ext = EXT_MAP[format] || 'png'
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const re = new RegExp(`^${escaped}(?:-\\d+)?\\.${ext}$`)
        const images = fs.readdirSync(dir)
          .filter(f => re.test(f))
          .sort()
          .map(f => path.join(dir, f))
        resolve({ success: true, outputDir: dir, images })
      } else {
        reject(new Error(stderr.trim() || `pdftoppm exited with code ${code}`))
      }
    })

    proc.on('error', (err) => reject(err))
  })
})

ipcMain.handle('show-item-in-folder', (event, filePath) => {
  shell.showItemInFolder(filePath)
})
