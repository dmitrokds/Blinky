const { app, BrowserWindow, Menu, Tray, ipcMain, globalShortcut, screen } = require('electron/main')
const { nativeImage } = require('electron/common')

const path = require("path");

const Store = require('electron-store')
const store = new Store()

let workMinsBasic = store.get('workMins', 20)


let tray;


let tipWindow;
let restWindow;
let settingsWindow;
let reminderWindow;


let workMinsTimer;
let workMinsLeft;

let workSecsTimer;
let workSecsLeft;


function startWorkMinsTimer() {
    if (workMinsTimer) clearInterval(workMinsTimer)
    tray.setTitle(` ${workMinsLeft} m`)

    workMinsTimer = setInterval(() => {
        workMinsLeft -= 1
        tray.setTitle(` ${workMinsLeft} m`)

        if (workMinsLeft === 1) {
            clearInterval(workMinsTimer);
            workMinsTimer = null;

            return startWorkSecsTimer();
        }
    }, 60*1000)

}



function startWorkSecsTimer() {
    if (workSecsTimer) clearInterval(workSecsTimer)
    tray.setTitle(` ${workSecsLeft} s`)
    
    workSecsTimer = setInterval(() => {
        workSecsLeft -= 1
        tray.setTitle(` ${workSecsLeft} s`)

        if (workSecsLeft <= 0) {
            clearInterval(workSecsTimer)
            workSecsTimer = null;

            if (tipWindow && !tipWindow.isDestroyed()) tipWindow.close();
            if (reminderWindow && !reminderWindow.isDestroyed()) reminderWindow.close();

            return startRestSecsTimer();
        } 
        
        if (workSecsLeft <= 5) {
            if (!tipWindow || tipWindow.isDestroyed()) {
                openCursorTip();
            }
            
            tipWindow.webContents.executeJavaScript(`
                document.querySelector('.text').textContent = "Starting break in ${workSecsLeft}";
            `);
        }

        if (workSecsLeft <= 60) {
            if (!reminderWindow || reminderWindow.isDestroyed()) {
                openReminder();
            }
            
            reminderWindow.webContents.executeJavaScript(`
                document.querySelector('.title').textContent = "Almost time - 00:${workSecsLeft<10 ? '0'+workSecsLeft:workSecsLeft}";
            `);
        }
    }, 1000)
}


function startRestSecsTimer() {
    restWindow = new BrowserWindow({
        fullscreen: true,
        kiosk: true,
        alwaysOnTop: true,
        resizable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: true,
        autoHideMenuBar: true,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
        }
    })
    restWindow.setMenuBarVisibility(false)
    restWindow.loadFile(path.join(__dirname, 'rest.html'))


    ipcMain.on('skipBtn', () => {
        if (!restWindow || restWindow.isDestroyed()) return;

        restWindow.close();
        startLoop();
    });
    



    let lastEsc = 0;

    globalShortcut.register("Esc", () => {
        if (!restWindow || restWindow.isDestroyed()) return;

        const now = Date.now();

        if (now - lastEsc < 350) {
            restWindow.close();
            startLoop();
            
            lastEsc = 0;
            return;
        }

        lastEsc = now;
    });


    ipcMain.on('complete', () => {
        if (!restWindow || restWindow.isDestroyed()) return;

        restWindow.close();
        startLoop();
    });

    
}

function startLoop(updateTime = true) {
    if (updateTime) {
        workMinsLeft = workMinsBasic;
        workSecsLeft = 59;
    }
    tray.setTitle(``)

    if (tipWindow && !tipWindow.isDestroyed()) tipWindow.close();

    if (reminderWindow && !reminderWindow.isDestroyed()) reminderWindow.close();

    if (restWindow && !restWindow.isDestroyed()) restWindow.close();

    clearInterval(workMinsTimer);
    clearInterval(workSecsTimer);

    startWorkMinsTimer();
}


app.whenReady().then(() => {
    const trayIcon = nativeImage.createFromPath(path.join(__dirname, "blinky.png"))
    trayIcon.setTemplateImage(true);
    tray = new Tray(trayIcon)
    tray.setToolTip('Blinky')

    const green = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAACOSURBVHgBpZLRDYAgEEOrEzgCozCCGzkCbKArOIlugJvgoRAUNcLRpvGH19TkgFQWkqIohhK8UEaKwKcsOg/+WR1vX+AlA74u6q4FqgCOSzwsGHCwbKliAF89Cv89tWmOT4VaVMoVbOBrdQUz+FrD6XItzh4LzYB1HFJ9yrEkZ4l+wvcid9pTssh4UKbPd+4vED2Nd54iAAAAAElFTkSuQmCC')

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Settings',
            click: () => {
                if (settingsWindow && !settingsWindow.isDestroyed()) {
                    settingsWindow.close()
                }

                settingsWindow = new BrowserWindow({
                    webPreferences: {
                        nodeIntegration: true,
                        contextIsolation: false
                    }
                })
                settingsWindow.loadFile(path.join(__dirname, 'settings.html'))



                clearInterval(workMinsTimer);
                clearInterval(workSecsTimer);

                if (tipWindow && !tipWindow.isDestroyed()) tipWindow.close();

                if (reminderWindow && !reminderWindow.isDestroyed()) reminderWindow.close();

                if (restWindow && !restWindow.isDestroyed()) restWindow.close();




                settingsWindow.webContents.executeJavaScript(`
                    document.querySelector('.workMins').value = "${workMinsBasic}";
                `);

                ipcMain.on('settingsSet', (_, data) => {
                    if (!settingsWindow || settingsWindow.isDestroyed()) return;
                    workMinsBasic = data.workMins
                    store.set('workMins', workMinsBasic)
                });

                settingsWindow.on('blur', () => {
                    if (!settingsWindow.isDestroyed()) settingsWindow.close()
                })

                settingsWindow.on('closed', () => {
                    startLoop();
                })

            }
        },
        {
            label: "Pause",
            click: () => {
                tray.setTitle(` paused`)

                clearInterval(workMinsTimer);
                clearInterval(workSecsTimer);

                if (tipWindow && !tipWindow.isDestroyed()) tipWindow.close();

                if (reminderWindow && !reminderWindow.isDestroyed()) reminderWindow.close();

                if (restWindow && !restWindow.isDestroyed()) restWindow.close();

                tray.setContextMenu(contextMenuResume)
            }
        },
        { role: 'quit' }
    ])

    const contextMenuResume = Menu.buildFromTemplate([
        {
            label: 'Settings',
            click: () => {
                if (settingsWindow && !settingsWindow.isDestroyed()) {
                    settingsWindow.close()
                }

                settingsWindow = new BrowserWindow({
                    webPreferences: {
                        nodeIntegration: true,
                        contextIsolation: false
                    }
                })
                settingsWindow.loadFile(path.join(__dirname, 'settings.html'))


                settingsWindow.webContents.executeJavaScript(`
                    document.querySelector('.workMins').value = "${workMinsBasic}";
                `);

                ipcMain.on('settingsSet', (_, data) => {
                    if (!settingsWindow || settingsWindow.isDestroyed()) return;
                    workMinsBasic = data.workMins
                    store.set('workMins', workMinsBasic)
                });

                settingsWindow.on('blur', () => {
                    if (!settingsWindow.isDestroyed()) settingsWindow.close()
                })
            }
        },
        {
            label: "Resume",
            click: () => {
                startLoop();
                tray.setContextMenu(contextMenu)
            }
        },
        { role: 'quit' }
    ])

    tray.setContextMenu(contextMenu)
    startLoop();
})


app.on('window-all-closed', function () {
})














function openCursorTip() {
    if (tipWindow && !tipWindow.isDestroyed()) return;

    tipWindow = new BrowserWindow({
        width: 320,
        height: 64,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        focusable: false,
        alwaysOnTop: true,
        hasShadow: false,
        skipTaskbar: true,
        show: false,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            backgroundThrottling: false,
        }
    });

    tipWindow.loadFile(path.join(__dirname, 'cursor.html'))

    tipWindow.once("ready-to-show", () => tipWindow.showInactive());

    const interval = setInterval(() => {
        if (!tipWindow || tipWindow.isDestroyed()) return clearInterval(interval);
        const p = screen.getCursorScreenPoint();
        tipWindow.setPosition(p.x + 16, p.y + 14, false);
    }, 16);
}

function openReminder() {
    if (reminderWindow && !reminderWindow.isDestroyed()) return;

    reminderWindow = new BrowserWindow({
        width: 760,
        height: 180,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        focusable: false,
        alwaysOnTop: true,
        hasShadow: false,
        skipTaskbar: true,
        show: false,
        webPreferences: { nodeIntegration: true, contextIsolation: false },
    });

    reminderWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    reminderWindow.loadFile(path.join(__dirname, 'reminder.html'))

    reminderWindow.once("ready-to-show", () => reminderWindow.showInactive());

    reminderWindow.setIgnoreMouseEvents(true, { forward: true });
    ipcMain.on('overlayClickable', () => {
        if (!reminderWindow || reminderWindow.isDestroyed()) return;
        reminderWindow.setIgnoreMouseEvents(false, { forward: true });
    });
    ipcMain.on('notOverlayClickable', () => {
        if (!reminderWindow || reminderWindow.isDestroyed()) return;
        reminderWindow.setIgnoreMouseEvents(true, { forward: true });
    });
    
    const place = () => {
        if (!reminderWindow || reminderWindow.isDestroyed()) return;
        const display = screen.getPrimaryDisplay();
        const { x, y } = display.workArea;
        reminderWindow.setPosition(x + 18, y + 18, false);
    };

    place();
    screen.on("display-metrics-changed", place);
    screen.on("display-added", place);
    screen.on("display-removed", place);

    ipcMain.on('startBtnReminder', () => {
        if (tipWindow && !tipWindow.isDestroyed()) tipWindow.close();
        if (reminderWindow && !reminderWindow.isDestroyed()) reminderWindow.close();

        workSecsLeft=0
    });
    ipcMain.on('plus1BtnReminder', () => {
        workMinsLeft+=1
        startLoop(false);
    });
    ipcMain.on('plus5BtnReminder', () => {
        workMinsLeft+=5
        startLoop(false);
    });
    ipcMain.on('skipBtnReminder', () => {
        startLoop();
    });
}
