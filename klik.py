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
time.sleep(14); tap('Nastavení',wait=20); time.sleep(2); reach('Přidat dlaždici'); tap('Přidat dlaždici'); time.sleep(4); shot('1'); tap('Add tile','ADD TILE',wait=5); time.sleep(2); shot('2')
reach('Zálohovat teď'); tap('Zálohovat teď'); time.sleep(4); shot('3'); tap('Zálohovat teď'); time.sleep(4); print('LOG soubory',sh('ls','-l','/sdcard/Download/Ukolix/').replace(chr(10),' | ')); print('LOG obsah',sh('head','-c','120','/sdcard/Download/Ukolix/'+(sh('ls','/sdcard/Download/Ukolix/').split(chr(10)) or [''])[0].replace(' ','\\ ')).replace(chr(10),' '))
tap('Obnovit ze zálohy'); time.sleep(5); shot('4'); shot('5'); shot('6')
