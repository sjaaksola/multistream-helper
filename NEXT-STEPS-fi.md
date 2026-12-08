# Multistream Helper 1.3.0

[English](NEXT-STEPS-en.md)

## GitHub ja päivitykset

- [ ] Vaihda sovelluksen nimeksi **Multistream Helper** ja GitHub-repon nimeksi `multistream-helper` 1.3.0:n julkaisun yhteydessä. Päivitä paikallinen `origin`, dokumentaation linkit, pakettien nimet ja päivitysten osoitteet. Tarkista, että vanhat tilit, tyylit ja OBS-osoite toimivat päivityksen jälkeen.
- [ ] Tarkista alkuperäisen koodin lisenssi ja tekijämerkinnät ennen repon avaamista julkiseksi. Pidä `.env`, tunnukset ja paikalliset asetukset erillään lähdekoodista ja julkaisupaketeista.
- [ ] Julkaise Windows-asennusohjelma ja portable-versio GitHub Releasesissä. Kirjaa käyttäjille näkyvät muutokset englanniksi [changelogiin](CHANGELOG.md) tunnisteilla `NEW`, `CHANGED`, `FIX`, `REMOVED` ja `DOCS`. Käytä version merkintöjä myös GitHubin julkaisutekstissä.
- [ ] Tarkista sovellusta avattaessa, onko GitHub Releasesissä uudempi vakaa versio. Näytä löydetty versionumero ja kysy, haluaako käyttäjä ladata päivityksen.
- [ ] Asennettu versio lataa ja tarkistaa uuden asennuspaketin. Sen jälkeen sovellus sulkeutuu, asentaa päivityksen ja käynnistyy uudelleen. Valmistele päivitysmetadata ja paketin aitouden tarkistus.
- [ ] Portable-version päivitys lataa vastaavan portable-tiedoston. Käyttäjä vaihtaa `.exe`-tiedoston itse.

## Käyttöliittymä ja OBS

- [ ] Poista vanha `Cako Zone Viewer Counter v1.0.0` -otsikkokommentti Customize-editorin HTML- ja CSS-oletuspohjista. Säilytä lisenssin edellyttämät tekijämerkinnät.
- [ ] Näytä selaimen otsikossa uusi sovellusnimi ja käytä sovelluksen kuvaketta faviconina.
- [ ] Näytä pääikkunan vierityspalkki vain, kun ikkunan korkeus ei riitä sisältöön.
- [ ] Näytä onnistuneen **Save to OBS** -tallennuksen jälkeen käytössä oleva Browser Source -osoite, oletuksena `http://127.0.0.1:8787/`. Muistuta, että osoite voi jäädä URL-kenttään ja uudet tyylit saa OBS:ään painamalla **Refresh cache of current page** ja **OK**.
- [ ] Kysy ennen **Load defaults** -toimintoa ”Oletko varma, että haluat palauttaa tyylien oletusasetukset?” Näytä **Kyllä** ja **En**.

## Asetukset

- [ ] Lisää asetussivu, jossa ovat allekkain **General**, **Streaming accounts** ja **TTS (Text-to-Speech)**. Tallenna asetusmuutokset heti.
- [ ] Säilytä portable-version TTS-mallit, tyylit, julkiset kanavanimet ja muut tavalliset asetukset `.exe`-tiedoston vieressä. Säilytä tunnukset ja salaiset avaimet salattuina Windows-käyttäjän tiedoissa.

### General

- [ ] Käynnistä sovellus Windowsin käynnistyessä.
- [ ] Sovelluksen kieli. Englanti oletuksena ja suomi toisena vaihtoehtona. Tee alustavat käännökset tekoälyllä ja anna djsantun tarkistaa ne.
- [ ] Sovelluksen teema. Valitse **Tumma** tai **Vaalea**.
- [ ] Tarkista päivitykset sovelluksen avautuessa.

### Streaming accounts

- [ ] Lisää palvelukohtainen kirjautuminen chatin lukemista varten ja näytä kirjautumisen tila. Toteuta aluksi Twitch, Kick ja TikTok sen mukaan, miten kukin palvelu tarjoaa chatin luettavaksi.
- [ ] Lisää pääsivun Accounts-kortteihin **TTS**-valintaruutu **Show in OBS** -valinnan viereen. Valintaruutu ohjaa kyseisen palvelun chatin ääneenlukua.
- [ ] Jos chatin luku vaatii kirjautumisen ja oikeus puuttuu, harmaannuta valinta ja näytä hiiren osoittimella ”Kirjaudu palveluun käyttääksesi TTS:ää.” Salli valinta heti, kun tarvittava oikeus on myönnetty. Julkisessa chatissa valinta toimii ilman kirjautumista.

### TTS (Text-to-Speech)

- [ ] Käytä Piperia valittujen alustojen chatviestien lukemiseen. Kerro asetuksissa, että mallit ladataan tarvittaessa ja puhe tuotetaan paikallisesti. Lisää painike, joka avaa PiperHubin kieli- ja mallivalikoiman uudelle selaimen välilehdelle.
- [ ] Valitse TTS-kieli erikseen käyttöliittymän kielestä. Tarjoa englanti oletuksena ja suomi toisena vaihtoehtona. Näytä valitun kielen äänimallit toisessa valikossa ja lataa käyttäjän valitsema malli.
- [ ] Lisää säätimet puhenopeudelle (`length_scale`, pienempi arvo tarkoittaa nopeampaa puhetta) ja äänen vaihtelulle (`noise_scale`, käytä lähtöarvona mallin oletusta).
- [ ] Lisää yksirivinen kenttä testitekstille ja pyöreä valkoinen toistopainike, jossa on musta kolmio. Lue teksti nykyisellä äänellä ja säädöillä.
- [ ] Dokumentoi, miten TTS-äänen voi lisätä OBS Studioon.

## Dokumentaatio

- [ ] Täydennä lähdekoodin dokumentaatiota palvelimesta, alustojen tiedonhausta, ulkoasun tallennuksesta sekä julkaisuista ja päivityksistä.
- [ ] Päivitä README:n Windows-, OBS-, editori- ja päivitysohjeet. Ota valmiista 1.3.0-versiosta uudet kuvakaappaukset pääikkunasta, editorista ja OBS Browser Source -asetuksista.
- [ ] Myöhemmin, kun aikaa riittää, selvitä natiivin OBS Studio -pluginin toteutus.
