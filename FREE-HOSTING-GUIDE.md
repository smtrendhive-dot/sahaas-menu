# Sahaas Menu — Free hosting par chalana (bina domain khareede)

Is tareeqay se aapko ek muft link milega, masalan:
`https://sahaas-menu.onrender.com`

Cafe owner ko yehi link dein ge. Woh is link par apna account
banayega, login karega, aur us ka admin panel khul jayega jahan se
woh cafe ka naam, logo, menu, prices aur QR codes edit karega.

## Steps

1. **GitHub account banayein** (muft): github.com par signup karein.
2. GitHub par ek naya **repository** banayein, naam `sahaas-menu` rakhein.
3. Is app ki saari files (server.js, package.json, render.yaml,
   public folder, README) us repository mein upload karein.
   GitHub par "uploading an existing file" ka option hota hai.
4. **Render account banayein** (muft): render.com par GitHub se
   signup/login karein.
5. Render mein **New > Blueprint** chunein aur apna `sahaas-menu`
   repository select karein. Render khud `render.yaml` parh kar
   app chala dega.
   - Deploy ke waqt Render **MASTER_ADMIN_PASSWORD** poochhega —
     wahan apna master password likhein. Yeh password sirf aap ke
     paas rahega, kisi cafe owner ko na dein. (Agar baad mein
     badalna ho: Render → service → **Environment** →
     `MASTER_ADMIN_PASSWORD` ki value badal kar save karein.)
6. Kuch minute baad Render aapko link dega, masalan
   `https://sahaas-menu.onrender.com` — yehi aap ka muft wala
   "domain" hai.
7. Link khol kar khud ek test cafe account banayein, menu check
   karein, phir yehi link cafe owners ko dein.

## Admin panel kaise khulega?

- Cafe owner link kholega, **Sign up** karke apna cafe banayega
  (cafe ka naam, email, password).
- Login karte hi us ka **admin panel** khul jayega: naam, logo,
  menu, prices, deals, spin inaam, tables ke QR codes — sab wahan
  se edit hoga.
- Customer ko admin nahi dikhega. Customer sirf table ka QR scan
  karega aur menu khulega.

## Master Admin panel (sirf aap ke liye)

App ke malik (aap) ke liye ek alag panel hai:

- Link: apne Render link ke aakhir mein `/master` lagayein,
  masalan `https://sahaas-menu.onrender.com/master`
- Wahan wohi **master password** lagega jo deploy ke waqt
  `MASTER_ADMIN_PASSWORD` mein likha tha.
- Master panel mein saaray cafes, total orders/sales aur recent
  orders nazar aate hain. Wahan se aap kisi cafe ko **band (disable)**
  ya dobara **chala (enable)** sakte hain, owner ka **password reset**
  kar sakte hain, aur cafe **delete** bhi kar sakte hain.
- Har cafe owner ka apna alag email/password hota hai — woh sirf
  apna cafe kholta hai, master panel nahi khol sakta.

## Zaroori baatein (free hosting ki had)

- Free hosting par app kuch dair khaali rahe to **so jati hai**;
  pehla customer takreeban ek minute intezaar karega, phir app
  jaag jayegi.
- Free hosting par data hamesha save rehne ki **guarantee nahi** —
  restart par cafe accounts/menu ur sakta hai. Is liye free wala
  sirf demo aur pehle test ke liye hai.
- Jab cafe paisay dene lagein, tab paid hosting (takreeban
  $7/mahina) aur apna domain (takreeban $11/saal) lein, phir data
  mehfooz rahega aur app sust bhi nahi hogi.
