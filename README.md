# Sahaas Menu — Cafe QR Menu App

**Sahaas Menu** ek standalone web app hai jo cafe/restaurant ke liye hai:
customer table par laga **QR code scan** kare, menu dekhe, **order** kare,
order aane tak **game** khele, **spin wheel** se inaam jeete, **loyalty stamps**
jama kare aur **review** de. Cafe owner apne **admin panel** se naam, logo,
menu, prices, deals aur QR codes khud edit kare.

Yeh app **kisi Muse account ke baghair** aap ki apni domain/hosting par chalti hai.
Har cafe owner apna account banata hai aur sirf apna cafe dekhta hai —
ek cafe ka data dusre ko kabhi nazar nahi aata.

- **Zero npm dependencies** — sirf Node.js chahiye (18 ya us se naya; 22+ behtar).
- Storage: Node 22+ par built-in `node:sqlite`, warna JSON file (atomic writes).
  Data `data/` folder mein rehta hai.
- QR codes browser mein bante hain — koi bahar ki website/CDN istemal nahi hoti.

---

## 1. Apne computer par chalana (local test)

```bash
cd cafe-qr-app-standalone
node server.js
```

Browser mein kholein: <http://localhost:3000>

- Demo cafe (customer side): <http://localhost:3000/c/demo-cafe?table=3>
- Demo owner login: `demo@cafe.pk` / `demo1234`

> ⚠️ **Zaroori:** Demo account sirf test ke liye hai. Asal website par lagane
> ke baad isay zaroor badlein ya delete karein — warna koi bhi demo cafe
> ka admin khol sakta hai. (Delete karne ke liye `data/` folder hata kar
> server dobara start karein to demo dobara ban jayega; asal istemal mein
> pehle apna asal account banayein, phir demo ka password badalna ho to
> developer se kahein ya data file se demo user/cafe hata dein.)

## 2. Asal website par lagana (deploy)

App ko sirf ek cheez chahiye: **Node.js chalane wali hosting** aur ek **domain**.
Teen aasan tareeqay:

### Option A — Render / Railway jaisi hosting (sab se aasan)
1. Is folder ko GitHub par upload karein (ya hosting ka "upload zip" option use karein).
2. Nayi **Web Service** banayein, runtime **Node** chunein.
3. Start command: `node server.js` (ya `npm start`).
4. Hosting khud `PORT` de gi — app usay khud parh leti hai.
5. **Persistent disk / volume** zaroor lagayein aur us ka path `DATA_DIR`
   environment variable mein dein (masalan `DATA_DIR=/data`), warna
   restart par data ur sakta hai.
6. `SESSION_SECRET` environment variable mein ek lambi random value likhein.
7. `MASTER_ADMIN_PASSWORD` environment variable mein apna **master password**
   likhein (neeche Master Admin wala hissa parhein). Render Blueprint
   (`render.yaml`) use karein to deploy ke waqt Render khud yeh password
   poochhega (`sync: false`).

### Option B — Apna VPS (Ubuntu)
```bash
# Node 22 install karein (nodesource se), phir:
mkdir -p /var/www/sahaas-menu && cd /var/www/sahaas-menu
# is folder ki files yahan copy karein
PORT=3000 SESSION_SECRET="koi-lambi-random-value" node server.js
```
App ko hamesha chalaye rakhne ke liye `pm2` use karein:
```bash
npm install -g pm2
pm2 start server.js --name sahaas-menu
pm2 save && pm2 startup
```
Phir Nginx/Caddy se domain ko `localhost:3000` par proxy karein aur
HTTPS (Let's Encrypt) lagayein. Caddy se yeh do line mein ho jata hai:
```
menu.aapkidomain.pk {
    reverse_proxy localhost:3000
}
```

### Option C — Shared hosting
Sirf wohi shared hosting chalegi jo **Node.js apps** support karti ho
(aksar sasti PHP-only hosting nahi chalegi). Hosting lete waqt pehle pooch lein:
"Node.js 18+ app chal sakti hai?"

### Domain jorna
1. Domain khareedein (masalan `sahaasmenu.pk` ya cafe ke naam ka).
2. Hosting panel mein domain add karein; DNS mein hosting ki di hui
   A/CNAME record lagayein.
3. HTTPS on karein (aksar hosting muft deti hai). QR codes ke liye
   `https://` wala link hi istemal karein.

### Environment variables
| Variable | Matlab | Default |
|---|---|---|
| `PORT` | App kis port par chale | `3000` |
| `SESSION_SECRET` | Login cookie ki hifazat ke liye lambi random value | khud ban jati hai |
| `DATA_DIR` | Data (database) kahan save ho | `./data` |
| `MASTER_ADMIN_PASSWORD` | Master Admin panel ka password (app ke malik ke liye) | set na ho to master admin band |

## 3. Master Admin (app ke malik ke liye)

Sahaas Menu ke malik (aap) ke liye ek alag **Master Admin panel** hai,
jo password se khulta hai:

- **Link:** `https://aapkidomain.pk/master`
  (local test mein: <http://localhost:3000/master>)
- **Password:** server par `MASTER_ADMIN_PASSWORD` environment variable
  mein jo likha hai, wohi master password hai. Code mein koi tayyar
  (default) password nahi hai — agar yeh variable set na ho to master
  admin band rehta hai aur panel saaf bata deta hai ke password set karein.
- **Local computer par set karna:**
  ```bash
  MASTER_ADMIN_PASSWORD="apna-mazboot-password" node server.js
  ```
  (Windows PowerShell: `$env:MASTER_ADMIN_PASSWORD="apna-password"; node server.js`)
- **Render par set karna:** Render dashboard → apni service →
  **Environment** → `MASTER_ADMIN_PASSWORD` add karke apna password
  likhein aur save karein (service restart ho jayegi). Blueprint
  (`render.yaml`) se deploy karein to Render pehli dafa khud poochhega.
- **Password badalna:** bas environment variable ki value badal kar
  server restart kar dein. Purani master login sessions khud khatam
  ho jayengi.

Master panel mein aap yeh kar sakte hain:

- Saaray cafes ki list: naam, link, owner ka email, banne ki tareekh,
  menu items, orders aur sales (Rs).
- Kul hisaab: total cafes, total orders, total sales.
- Saaray cafes ke recent orders ek jagah.
- Kisi cafe ko **band (disable)** karna — band cafe ka customer menu
  "cafe abhi band hai" dikhata hai aur order nahi hota. Dobara
  **chala (enable)** bhi sakte hain.
- Cafe owner ka **password reset** karna — naya temporary password
  sirf ek dafa screen par dikhta hai, woh owner ko bhej dein.
- Cafe ko **delete** karna (naam likh kar confirm karna parta hai) —
  cafe, us ka menu/orders aur owner account sab khatam ho jata hai.

> 🔐 **Farq yaad rakhein:** Master password sirf aap ke paas hai.
> Har cafe owner ka apna alag email/password hota hai, jis se woh
> sirf apna cafe kholta hai. Cafe owner ya customer master panel
> nahi khol sakta. Master password kisi cafe owner ko na dein.

## 4. Cafe owner ke liye istemal

1. Website kholein → **Apna Cafe Banao** → cafe ka naam, email, password likhein.
   Sample menu, deal aur spin inaam pehle se lage milenge.
2. **Admin Panel → Settings** mein cafe ka naam, **logo upload**, tagline,
   WhatsApp number, auqaat, theme colour aur tables ki tadaad set karein.
3. **Menu** tab mein dishes, categories, prices aur photos apne hisaab se badlein.
   **Deals** aur **Spin Inaam** bhi yahin se badalte hain.
4. **QR Codes** tab mein har table ka QR code hai — **Sab Print Karein**
   dabayein, print karke har table par usi number wala QR lagayein.
5. Customer QR scan karega → menu khulega, table number khud select hoga →
   order karega → order **Admin → Orders** mein foran nazar aayega.
   Status badlein (Ban raha hai → Tayyar → Table par), customer ko live dikhega.
6. Waiter/pani/bill ki requests **Service** tab mein aati hain.
7. Spin inaam ka code **Orders** tab ke upar redeem karein;
   loyalty inaam customer ke mobile number se dein.

Har cafe ko alag link milta hai, masalan:
`https://aapkidomain.pk/c/chai-wala-cafe?table=3`

## 5. Hifazat (security) — kya pehle se hai

- Passwords **scrypt + salt** se hash hote hain, asal password kahin save nahi hota.
- Login cookie **httpOnly** aur signed hai.
- Admin APIs server par check hoti hain — har owner sirf apna cafe badal sakta hai.
- Order ki price hamesha server ke menu se lagti hai; customer price badal nahi sakta.
- Order tracking ke liye lamba random token chahiye — andaza lagana mumkin nahi.
- Spin wheel ek order par sirf ek dafa chalta hai; inaam code ek hi dafa redeem hota hai.
- Master Admin password se mehfooz hai (constant-time check, 5 ghalat
  koshishon par 15 minute ki rok, alag httpOnly session cookie jo
  12 ghante mein khatam ho jati hai).

## 6. Limitations (sach baat)

- Data ek hi file/database mein rehta hai — chhote/medium cafes ke liye
  bilkul theek hai, lekin hazaron cafes ya bohat zyada traffic ke liye
  asal database (PostgreSQL waghera) par jana hoga.
- Logo/dish photos app ke andar hi save hoti hain (client par chhoti karke,
  har photo ~700px). Bohat zyada photos se data file bari ho sakti hai.
- Online payment (card/JazzCash/Easypaisa) shamil nahi — bill cafe par hi
  liya jata hai. Chahiye ho to baad mein add ho sakta hai.
- Password bhool jane par email reset nahi hai — lekin Master Admin
  panel se aap owner ka password reset karke naya temporary password
  de sakte hain.
- Orders ki notification (sound/WhatsApp) nahi hai — counter par admin
  panel khula rakhein, naye orders wahan nazar aate hain.

## Files

```
server.js        — poora server (API + auth + storage), zero dependencies
public/index.html
public/app.js    — customer side + owner admin panel + master admin panel
public/qr.js     — QR code banane wala chhota sa encoder (koi CDN nahi)
public/style.css
package.json     — npm start = node server.js
data/            — database (pehli dafa khud banta hai; backup lete rahein!)
```

**Backup:** `data/` folder ki copy waqtan fawaqtan kahin aur save kar lein —
poora data (cafes, menu, orders) usi mein hai.
