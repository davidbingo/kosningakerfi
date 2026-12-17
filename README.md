# Kosningakerfi fyrir hluthafafundi – prófunarútgáfa

Vefsíða með fjórum hlutverkum (admin, starfsmenn fundar, fundarstjóri, fundargestir) og skjá fyrir kynningu.
Síðan sjálf er hýst á GitHub Pages en gögn og innskráning eru í sér Firebase-verkefni sem aðeins kosningakerfið notar.

> Aðeins fyrir tilbúin prufugögn. Ekki setja inn raunverulega hluthafaskrá eða kennitölur fyrr en öryggi og persónuvernd hafa verið yfirfarin.

## Skrár

| Skrá | Hlutverk |
|---|---|
| `index.html` | Síðan og útlitið |
| `js/app.js` | Öll virkni |
| `js/config.js` | Tenging við Firebase og netfang eiganda – **þú fyllir þetta út** |
| `firestore.rules` | Öryggisreglur sem framfylgja hlutverkum – **límdar inn í heilu lagi** |

## Uppsetning (um 15 mínútur)

### 1. Nýtt Firebase-verkefni
1. Í [Firebase Console](https://console.firebase.google.com): **Add project**, t.d. `kosningakerfi-prufa`. Google Analytics þarf ekki.
2. **Build › Firestore Database › Create database**. Veldu staðsetningu í Evrópu (t.d. `eur3` eða `europe-west1`) og *production mode*.
3. **Project settings › General › Your apps**: smelltu á vefmerkið (`</>`), gefðu forritinu nafn og afritaðu `firebaseConfig`. Firebase Hosting þarf ekki.

### 2. Innskráning
1. **Authentication › Get started › Sign-in method**
   - Kveiktu á **Email/Password** og hakaðu við **Email link (passwordless sign-in)**.
   - Kveiktu á **Anonymous** (fundargestir nota það áður en þeir slá inn kennitölu og kóða).
2. **Authentication › Settings › Authorized domains**: bættu við `<notandanafn>.github.io`.

### 3. Öryggisreglur
1. Opnaðu `firestore.rules` og skiptu `netfang@dæmi.is` út fyrir þitt netfang, með lágstöfum.
2. **Firestore Database › Rules**: eyddu því sem er fyrir, límdu alla skrána inn og smelltu á **Publish**.
3. Mælt er með að prófa reglurnar í **Rules Playground** á sama stað (t.d. að óinnskráður notandi geti ekki lesið `kosning/prufa/votes/…`).

### 4. Stillingar
Opnaðu `js/config.js`:
- Settu inn `firebaseConfig` úr **Project settings › General › Your apps** (úr skrefi 1).
- Settu þitt netfang í `OWNER_EMAIL`.

`apiKey` í Firebase er ekki leyndarmál. Öryggið felst í reglunum í skrefi 3.

### 5. GitHub Pages
1. Búðu til nýja geymslu á GitHub, t.d. `kosningakerfi`.
2. Settu allar skrárnar inn (Add file › Upload files, eða `git push`).
3. **Settings › Pages**: Source = *Deploy from a branch*, Branch = `main`, möppu `/ (root)`.
4. Eftir um mínútu er síðan á `https://<notandanafn>.github.io/kosningakerfi/`.

### 6. Fyrsta innskráning
1. Opnaðu `https://<notandanafn>.github.io/kosningakerfi/#admin`.
2. Sláðu inn netfangið úr `OWNER_EMAIL` og opnaðu hlekkinn sem kemur í tölvupósti **í sama vafra**.
3. Smelltu á **Hlaða inn öllum prufugögnum** undir Uppsetning og útlit.
4. Bættu starfsmönnum og fundarstjóra við undir **Notendur og hlutverk** (með netfangi). Þeir skrá sig síðan inn á sama hátt.

## Prófun
- **Fundargestir:** opnaðu `#gestur` í síma (eða skannaðu QR-kóðann). Kennitölu og kóða finnurðu undir Aðgangar og umboð › Sýna.
- **Skjár:** fundarstjóri eða admin opnar `#skjar` á tölvunni við skjávarpann.
- Prófaðu tvö tæki samtímis: kjóstu í síma og fylgstu með talningu í stjórnborðinu.

## Hvað reglurnar tryggja

| Gögn | Hver má lesa | Hver má skrifa |
|---|---|---|
| Stillingar, dagskrá, birtar niðurstöður | Allir innskráðir | Admin (fundarstjóri má aðeins breyta því sem er á skjá) |
| Notendur | Admin (hver notandi sinn eigin) | Admin |
| Hluthafaskrá | Admin, starfsmenn | Admin |
| Aðgangar og mæting | Admin, starfsmenn, fundarstjóri | Admin, starfsmenn |
| Hver hefur kosið (án vals) | Admin, starfsmenn, fundarstjóri | Fundargestur fyrir eigin umbjóðendur í opnu máli |
| **Hvernig var kosið** | **Aðeins admin**, og fundargestur sitt eigið atkvæði | Fundargestur fyrir eigin umbjóðendur í opnu máli, admin |
| Atvikaskrá | Admin | Admin, starfsmenn, fundarstjóri (aðeins nýjar færslur) |

Fundargestur finnur aðeins eigin aðgang með réttri samsetningu kennitölu og kóða. Lokað mál tekur ekki við atkvæðum.

## Takmarkanir prófunarútgáfunnar
- Rafræn skilríki eru ekki tengd. Fundargestir nota kennitölu og 6 stafa kóða.
- Starfsmenn nota innskráningarhlekk í tölvupósti. Microsoft-innskráningu (Entra ID) má bæta við síðar.
- Útreikningur á því hvort tillaga sé samþykkt eða felld er til viðmiðunar.
- Fyrir raunverulega notkun þarf öryggisúttekt og vinnslusamning, og nýtt verkefni (eða hreinsað) með raunverulegum notendum.
