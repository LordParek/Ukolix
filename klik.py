import subprocess,re,sys,time
def sh(*a): return subprocess.run(['adb','shell',*a],capture_output=True,text=True).stdout
def tap(*names,wait=15):
    end=time.time()+wait
    while time.time()<end:
        sh('uiautomator','dump','/sdcard/u.xml'); x=sh('cat','/sdcard/u.xml')
        for n in re.findall(r'<node [^>]*>',x):
            g=lambda k:(re.search(k+r'="([^"]*)"',n) or [0,''])[1]
            if any(m==g('text') or m==g('content-desc') or g('resource-id').endswith('/'+m) for m in names):
                b=list(map(int,re.findall(r'\d+',g('bounds')))); sh('input','tap',str((b[0]+b[2])//2),str((b[1]+b[3])//2)); print('LOG klik',names[0],g('class'),b); return True
        time.sleep(1)
    print('LOG nenalezeno',names[0],re.findall(r'(?:text|content-desc)="([^"]+)"',x)[:25]); return False
def shot(n): open(f'snimky/{n}.png','wb').write(subprocess.run(['adb','exec-out','screencap','-p'],capture_output=True).stdout)

T='cz.ukolix.app/cz.ukolix.app.DictateTile'
def st(): return sh('dumpsys','activity','activities').count('ukolix')

def top(name):
    sh('uiautomator','dump','/sdcard/u.xml'); x=sh('cat','/sdcard/u.xml'); m=re.search(r'text="'+name+r'"[^>]*bounds="\[\d+,(\d+)\]\[\d+,(\d+)\]',x); return (int(m[1]),int(m[2])) if m else (0,0)
def reach(name):
    for _ in range(40):
        a,b=top(name)
        if a>250 and b<2200 and b-a>60: return True
        sh('input','swipe','540','1700','540','1150','500'); time.sleep(1)
    print('LOG nedosaženo',name); return False


def press(name,done):
    for _ in range(10):
        a=top(name); time.sleep(2); b=top(name)
        if a==b and 250<a[0] and a[1]<2150 and a[1]-a[0]>60:
            sh('input','tap','540',str((a[0]+a[1])//2)); time.sleep(4)
            if done(): print('LOG hotovo',name,a); return True
        sh('input','swipe','540','1700','540','1300','600'); time.sleep(2)
    print('LOG nejde',name,top(name)); return False
def ui(): sh('uiautomator','dump','/sdcard/u.xml'); return sh('cat','/sdcard/u.xml')
files=lambda: sh('ls','/sdcard/Download/Ukolix/')
time.sleep(14); tap('Nastavení',wait=20); time.sleep(3)
press('Přidat dlaždici',lambda: 'package="com.android.systemui"' in ui()); shot('1'); print('LOG okno',re.findall(r'text="([^"]+)"',ui())[:8]); tap('Add tile','ADD TILE','Add',wait=5); time.sleep(3); shot('2')
press('Zálohovat teď',lambda: '.json' in files()); tap('Zálohovat teď'); time.sleep(4); shot('3'); print('LOG soubory',files().replace(chr(10),' | '))
press('Obnovit ze zálohy',lambda: 'documentsui' in ui()); shot('4'); tap('Ukolix-zaloha-2026-12-29.json',wait=8); time.sleep(4); shot('5'); shot('6')
