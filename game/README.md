# Tshkent City — ochiq dunyo 3D prototipi (three.js)

Original 3D shahar o'yini prototipi. GTA 5 ning nusxasi emas: shahar, nomlar va dizayn o'zimizniki.

## Ishga tushirish

```bash
cd game
npm install
npm run dev      # http://localhost:3000 (0.0.0.0 ga bog'langan)
npm run build    # production build (dist/)
```

## Kompyuterda ishga tushirish

1. Node.js 18+ o'rnatilgan bo'lsin.
2. Papkada: `npm install`
3. `npm run dev` buyrug'ini bering.
4. Brauzerda oching: http://localhost:3000
5. Telefonda ochish uchun kompyuter va telefon bir Wi-Fi da bo'lsin, keyin `http://<kompyuter-IP>:3000` (IP ni `ipconfig` yoki `ifconfig` bilan toping).

## Hozircha bor narsalar

- Protsedural shahar: 11x11 yo'l tarmog'i, 100+ blok, balandliklari har xil binolar, deraza teksturali fasadlar, tomlar, antennalar.
- Parklar, palmalar, ko'cha chiroqlari (InstancedMesh), to'xtab turgan mashinalar.
- Do'kon yozuv panellari (original nomlar), tom uskunalari, ko'chadagi daraxtlar.
- Chorrahalardagi zebra chiziqlari va shahar g'arbidagi ko'rfaz (suv, to'siq sifatida).
- Harakatlanuvchi trafik (36 ta mashina, o'ng tomonda harakat) va 48 ta piyoda.
- Qahramon: anima3d (MIT) bilan yaratilgan rigged odam, kiyimi rasmdagi Darius Cole ga yaqin (oq futbolka, qora shim, qisqa soch).
  Animatsiya: turish, yurish, yugurish (Shift) — tezlikka qarab aralashtiriladi. Sakrash (Space) hozircha faqat fizika (maxsus poza yo'q).
  Model fayli yo'q, hammasi kod bilan hosil qilinadi. Rasmdagi aniq yuz, oq krossovka va shim chiziqlari hali yo'q.
- Mashina: E tugmasi bilan o'tirish/tushish, WASD bilan haydash, bino va mashinalar bilan to'qnashuv.
- Kamera: uchinchi shaxs, sichqoncha bilan aylantirish, g'ildirak bilan masofa.
- HUD: mini-xarita, joy nomi, tezlik, pul ko'rsatkichi.

## 1–4 bosqich (qo'shilgan)

1. **Svetofor:** chorrahalarda 20 soniyalik sikl (z/x yo'nalishlar). Mashinalar qizil/sariqda to'xtash chizig'ida sekinlashadi.
2. **Kun va tun sikli:** 6 daqiqada to'liq kun. Quyosh harakati, osmon, tuman va chiroqlar o'zgaradi. HUD'da soat ko'rsatiladi.
3. **Hududlar:** g'arb — port (konteyner hovlilari, past binolar); sharq — turar joy (past binolar); markaz — baland binolar.
4. **Eshik va balkonlar:** har bir binoda kirish eshigi; baland binolarda balkonlar va panjaralar.

## Tuzatilgan kamchiliklar

- Mashinalar navbati: oldingi mashina orqasida tezlik va masofa bo'yicha to'xtaydi, ustma-ust kelmaydi.
- Eshik va balkonlar: eshik ramkasi, tutqich, tent, do'kon oynasi, balkon panjarasi.
- Svetofor: har chorrahaning to'rt burchagida, yuqoridagi bosh z-yo'nalish, pastdagisi x-yo'nalish uchun.
- Balkonlarda gulli tuvaklar va tayanchli panjaralar.

## Vizual yaxshilanishlar

- Atrof-muhit aks etishi (PMREM): metall, shisha va suv kun/tun bo'yicha real aks etadi.
- Mashina kuzovi va kabinasi yumaloq qirrali (ExtrudeGeometry), yon oynalari shisha.
- Daraxt tojlari notekis, tabiiy shaklda.
- Hali geometrik qolgan: binolar (quti), yo'llar, palma va chiroq ustunlari. Haqiqiy teksturali modellar kerak.

## Keyingi qadamlar (GTA 5 darajasiga yaqinlashish uchun)

- Haqiqiy rigged 3D personaj modeli (GLB) va animatsiya kutubxonasi — rasmdagi 11 ta harakat uchun.
- PBR teksturalar, HDRI osmon, dinamik kun/tun sikli, soyalar sifatini oshirish.
- Trafik chiroqlari, yo'l qoidalari, NPC AI, sirtqi to'siqlarni aniqroq hisoblash.
- Qurol, missiyalar, tovush (musiqa va muhit ovozi).
