# Multistream Helper 1.3.0

[English](NEXT-STEPS-en.md)

## GitHub ja päivitykset

- [x] Vaihda sovelluksen ja pakettien nimeksi **Multistream Helper** ja säilytä nykyinen Windows-profiili.
- [x] Vaihda GitHub-repon nimeksi `multistream-helper` ja päivitä `origin` sekä julkaisulinkki. Päivitysrajapinta käyttää repon tunnistetta.
- [ ] Tarkista tilit, tyylit ja OBS-osoite asennetun ja portable-version päivityksen jälkeen.
- [x] Hanki Cako Zonelta lupa julkaista muokattu katsojalaskuri MIT-lisenssillä ja sisällyttää se ilmaisiin Windows-paketteihin. Säilytä README:ssä tekijämaininta sekä linkit alkuperäiseen laskuriin ja YouTube-kanavaan.
- [ ] Varmista ennen repon avaamista julkiseksi, etteivät Git-historia tai julkaisupaketit sisällä tunnuksia, paikallisia asetuksia tai `.env`-tiedostoa ja että Windows-paketeissa on mukana lisenssi.
- [ ] Julkaise Windows-asennusohjelma ja portable-versio GitHub Releasesissä. Kirjaa käyttäjille näkyvät muutokset englanniksi [changelogiin](CHANGELOG.md) tunnisteilla `NEW`, `CHANGED`, `FIX`, `REMOVED` ja `DOCS`. Käytä version merkintöjä myös GitHubin julkaisutekstissä.
- [x] Tarkista sovellusta avattaessa, onko GitHub Releasesissä uudempi julkinen vakaa versio. Näytä löydetty versionumero ja tarjoa linkki lataussivulle.
- [ ] Asennettu versio lataa ja tarkistaa uuden asennuspaketin. Sen jälkeen sovellus sulkeutuu, asentaa päivityksen ja käynnistyy uudelleen. Valmistele päivitysmetadata ja paketin aitouden tarkistus.
- [x] Lataa portable-versiolle vastaava Windows x64 -paketti ja tarkista koko sekä SHA-256 GitHubin julkaisutiedoista. Käyttäjä avaa uuden `.exe`-tiedoston itse.
- [ ] Varmista portable-päivityksen lataus oikealla julkisella GitHub-julkaisulla.

## Käyttöliittymä ja OBS

- [x] Poista vanha `Cako Zone Viewer Counter v1.0.0` -otsikkokommentti Customize-editorin HTML- ja CSS-oletuspohjista. Säilytä tekijämaininta README:ssä.
- [x] Näytä selaimen otsikossa uusi sovellusnimi ja käytä sovelluksen kuvaketta faviconina.
- [x] Näytä pääikkunan vierityspalkki vain, kun ikkunan korkeus ei riitä sisältöön.
- [x] Näytä onnistuneen **Save to OBS** -tallennuksen jälkeen käytössä oleva Browser Source -osoite, oletuksena `http://127.0.0.1:8787/`. Muistuta, että osoite voi jäädä URL-kenttään ja uudet tyylit saa OBS:ään painamalla **Refresh cache of current page** ja **OK**.
- [x] Lisää **Load defaults** -toiminnolle vahvistus. Suomenkielinen sovellus kysyy ”Oletko varma, että haluat palauttaa tyylien oletusasetukset?” ja näyttää **Kyllä** ja **En**.

## Asetukset

- [x] Lisää **General**-asetukset, jotka tallentuvat automaattisesti.
- [x] Lisää **General**-asetusten alle **TTS (Teksti puheeksi)**.
- [x] Näytä **Yleiset**, **Striimaustilit** ja **TTS** asetusikkunan omina välilehtinä.
- [x] Säilytä portable-version Piper-puhemoottori ja äänimallit `.exe`-tiedoston vieressä.
- [x] Siirrä portable-version tyylit, julkiset kanavanimet ja tavalliset asetukset `.exe`-tiedoston viereen. Säilytä tunnukset ja salaiset avaimet salattuina Windows-käyttäjän tiedoissa.

### General

- [x] Avaa paketoitu sovellus Windowsiin kirjauduttaessa. Portable-version käynnistyspolku osoittaa ulompaan `.exe`-tiedostoon.
- [x] Sovelluksen kieli. Englanti oletuksena ja suomi toisena vaihtoehtona. Alustavat tekoälykäännökset ovat valmiina djsantun tarkistettaviksi.
- [x] Sovelluksen teema. Valitse **Tumma** tai **Vaalea**.
- [x] Lisää valinta päivitysten tarkistamiseen sovelluksen avautuessa.

### Streaming accounts

- [x] Lisää Twitch-kirjautuminen selaimessa ja näytä kirjautumisen tila. Käytä Kickin ja TikTokin julkisia chatyhteyksiä.
- [x] Lisää palvelukuvakkeet ja yhdistämispainikkeet. Tue julkisen Twitch Client ID:n määrittämistä buildiin yhden painikkeen selainvaltuutusta varten.
- [x] Rekisteröi ja määritä Multistream Helperin julkinen Twitch Client ID.
- [ ] Viimeistele Twitchin selainvaltuutus kirjautuneena ja varmista livechat paketoidussa buildissa.
- [ ] Arvioi YouTube-chatin API-avain tai Google-valtuutus sekä Facebook-sivun kommenttien Meta-valtuutus ennen niiden TTS-valintojen lisäämistä.
- [x] Lisää tuettujen alustojen tilikortteihin **TTS**-valinta OBS-näyttövalinnan rinnalle. Harmaannuta valinta, kun kanava tai kirjautuminen puuttuu, ja kerro syy ohjetekstillä.
- [ ] Testaa Twitchin kirjautuminen ja TikTokin chat oikeissa liveissä. Varmista OBS:n sovellusäänen kaappaus Windowsissa.

### TTS (Text-to-Speech)

- [x] Tuota testipuhe paikallisesti Piperilla ja lisää linkki PiperHubin kieli- ja mallivalikoimaan.
- [x] Jonota valittujen alustojen uudet chatviestit Piper-ääniasetuksilla. Lisää muokattava luentamalli, jossa voi käyttää käyttäjänimeä, näyttönimeä, alustaa ja kommenttia.
- [x] Valitse TTS-kieli erikseen käyttöliittymän kielestä. Tarjoa käytössä olevan Piper-luettelon yhden puhujan äänimallit ja pidä englanti oletuksena. Näytä valitun kielen äänimallit toisessa valikossa ja näytä latauspalkki, koko ja nopeus.
- [x] Lisää TTS-äänenvoimakkuus ja vahvistus ennen ääniasetusten palauttamista oletuksiin.
- [x] Lisää säätimet puhenopeudelle (`length_scale`, pienempi arvo tarkoittaa nopeampaa puhetta) ja äänen vaihtelulle (`noise_scale`, käytä lähtöarvona mallin oletusta).
- [x] Lisää yksirivinen kenttä testitekstille ja pyöreä valkoinen toistopainike, jossa on musta kolmio. Lue teksti nykyisellä äänellä ja säädöillä.
- [x] Dokumentoi, miten TTS-äänen voi lisätä OBS Studioon.
- [ ] Selvitä valinnaisen ElevenLabs API -tuen lisäämistä Piperin rinnalle, jotta chatviestit voi lukea luonnollisemman kuuloisilla TTS-äänillä. Tarkista ilmaistason käyttörajat ja se, vaatiiko aiottu käyttö maksullisen tilauksen. [ElevenLabsin API-tilaukset](https://elevenlabs.io/pricing/api)

## Dokumentaatio

- [ ] Täydennä lähdekoodin dokumentaatiota palvelimesta, alustojen tiedonhausta, ulkoasun tallennuksesta sekä julkaisuista ja päivityksistä.
- [ ] Päivitä README:n Windows-, OBS-, editori- ja päivitysohjeet. Ota valmiista 1.3.0-versiosta uudet kuvakaappaukset pääikkunasta, editorista ja OBS Browser Source -asetuksista.
- [ ] Myöhemmin, kun aikaa riittää, selvitä natiivin OBS Studio -pluginin toteutus.
