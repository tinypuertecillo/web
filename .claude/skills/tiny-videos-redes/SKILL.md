---
name: tiny-videos-redes
description: Crear videos verticales con IA para las redes de Tiny Puertecillo (TikTok e Instagram), de punta a punta - guion calzado a los segundos, imagen base en Gemini, clips en Google Flow con voz y lipsync, montaje con ffmpeg y guardado en el Drive con su texto y hashtags. Úsala cuando Mario pida un video, un reel, un clip de Flow, un guion para redes o publicar algo en TikTok o Instagram de Tiny Puertecillo.
---

# Videos para redes de Tiny Puertecillo

Responder en español de Chile, corto y simple. Nada se publica ni se sube a una demo o cuenta real sin el visto bueno de Mario.

## 0. Antes de escribir una sola línea
- Preguntar si el video es **de marca o de dolor** (regla de Cerebro, `_cerebro/recursos-compartidos/videos-dolor-y-marca.md`).
- Leer la planilla de estrategia: `H:\Mi unidad\Redes Sociales\Informes\Planilla_Estrategia_Redes_Tiny_<fecha>.xlsx`, hojas **Estrategia** y **Hashtags** (se abre con `python -I -c "import openpyxl..."`). De ahí salen los pilares, las reglas de texto y los hashtags medidos.
- **Nada de alcohol en pantalla ni en el texto.** TikTok eliminó el video del 29-12-2026 y le dio a la cuenta su **primera advertencia** porque la pareja aparecía con copas de vino. No van copas de vino, cerveza ni tragos en **ninguna** imagen ni en **ningún** clip, aunque solo se vean de fondo o en una sola toma: basta un fotograma para que lo bajen. Reemplazar por tazas de café o té, jugo o agua con limón. Tampoco mencionar vino ni "una copa" en el `texto.txt` ni en los hashtags.
- Usar **solo las imágenes que mandó Mario**. Si manda una foto de referencia lejana (por ejemplo una toma de dron), sirve para describirle el lugar a Gemini, no como primer fotograma.

## 1. Guion calzado a los segundos
Un clip de Flow dura **8 segundos**. A ritmo natural en español entran **110 a 135 caracteres** (unas 20 palabras, ~2,5 palabras por segundo). Sobre 150 la voz se atropella o se corta.
- Repartir el texto de Mario en bloques de ese largo, uno por clip, y decirle **qué se recortó** para que calzara.
- Un video de 16 s son dos clips de 8 s.
- El dominio se dice **"tinypuertecillo punto cl"** (si se escribe "tinypuertecillo.cl" la voz lee cosas raras); en pantalla va `www.tinypuertecillo.cl`.

## 2. Imagen base (lo que más decide el resultado)
Veo anima lo que ve en el primer fotograma. Entonces:
- **Si la persona habla a cámara** (lo que pide Mario): la imagen tiene que tenerla **de frente, mirando al lente, en plano medio corto**, con la cara grande y nítida en la mitad superior del cuadro. Si queda lejos, el lipsync no se aprecia: pedir "la cámara mucho más cerca de ella".
- **Nunca** pedir que camine o recorra: inventa muebles y deforma el lugar. Cámara fija, un solo plano.
- Se prepara en **Gemini** (`gemini.google.com`) con la cuenta `tinypuertecillospa@gmail.com`: subir la foto real y pedir la edición (despejar superficies, agregar objetos, girar a la persona, reencuadrar a **vertical 9:16**).
- Para descargar: el ícono de descarga abre la ventana "Vínculo público"; el botón **Descargar** está abajo a la izquierda. Cerrar la ventana después.

## 3. Generar los clips en Google Flow
- Cuenta: la que diga Mario. **Créditos medidos (dic 2026):** cada video de 8 s con Omni 1.2 Flash cuesta **24 créditos** y cada cuenta parte con 50, o sea dos clips (un video de 16 s) por cuenta. **La renovación diaria no es confiable:** el menú dice una hora (ModuloLab 13:00, Tiny Puertecillo 19:06, CargaBox 12:40), pero el 2026-12-24 ModuloLab seguía en 2 créditos cinco horas después de su hora. **Antes de prometer un video, abrir el menú de la cuenta y leer cuántos puntos quedan**, y decírselo a Mario. Cuentas disponibles en el Chrome de Mario: ModuloLab, Tiny Puertecillo, CargaBox, Ecomoving, Modulo Shop y la personal. Cambiar de cuenta es más rápido por URL (`flow.google.com/u/0/`, `/u/1/`...) que por el menú.
- Cambiar de cuenta: avatar arriba a la derecha → "Cambiar de cuenta".
- **Subir la imagen: el selector de archivos del sistema no se puede manejar.** Lo que sí funciona es pegarla desde el portapapeles:
  ```
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $img = [System.Drawing.Image]::FromFile("<ruta de la imagen>")
  [System.Windows.Forms.Clipboard]::SetImage($img)
  $img.Dispose()
  ```
  y después, en el campo "¿Qué quieres crear?", `ctrl+v`.
- Flow pide aprobar el gasto en el chat ("¿Quieres que empiece a generar 1 video, que cuesta 24 puntos?") → **Aprobar** (nunca "Aprobar siempre").
- Descargar en **720p** ("Tamaño original"); 1080p y 4K piden plan pagado. El video queda en la biblioteca del proyecto: pasar el mouse por su tarjeta, clic en el **⋮** de arriba a la izquierda → Descargar → 720p.

### Plantilla de prompt
> Crea un video vertical 9:16 de 8 segundos usando esta imagen como primer fotograma. La mujer mira directamente a la cámara y habla a la cámara, con sincronización de labios exacta con el diálogo, expresión cálida y gestos naturales y suaves con las manos. Cámara fija, sin movimiento de cámara y sin cortes, un solo plano. Dice exactamente, en español de Chile con acento chileno natural (no neutro, no mexicano, no español): "<texto del clip>". Sonido ambiente suave de <lugar>. Sin música, sin subtítulos y sin texto en pantalla.

**Acento:** aunque se pida, Veo se desvía a neutro a mitad del clip. Ayuda escribir el diálogo con giros chilenos de verdad ("acá", "tranquilito", "rico") y frases cortas. Claude **no puede escuchar el audio**: el acento y el lipsync siempre los revisa Mario antes de publicar.

### Continuidad entre el clip 1 y el 2
Sacar el último fotograma del clip 1 y usarlo como primer fotograma del clip 2:
```
ffmpeg -sseof -0.1 -i clip1.mp4 -frames:v 1 -update 1 -y ultimo.jpg
```
En el prompt del clip 2 agregar: "Es la continuación del video anterior: la misma mujer, mismo lugar, misma ropa y misma luz. En el primer medio segundo levanta la mirada hacia la cámara y habla."

## 4. Montaje con ffmpeg
Unir los clips:
```
printf "file 'clip1.mp4'\nfile 'clip2.mp4'\n" > lista.txt
ffmpeg -f concat -safe 0 -i lista.txt -c copy -y base.mp4
```
**Para mostrar una foto de un lugar** (un mirador, una playa, la tiny): va en **recuadro sobre ella**, no en corte a pantalla completa, así no se pierde el hilo ni el lipsync. Ubicar el momento exacto midiendo dónde habla:
```
ffmpeg -i clip.mp4 -af silencedetect=noise=-30dB:d=0.25 -f null - 2>&1 | grep silence_
```
**Si no detecta ningún silencio** (pasa cuando hay sonido ambiente de olas o viento todo el rato), medir el nivel de voz por ventanas, que sí funciona:
```
ffmpeg -v error -i clip.mp4 -af "highpass=f=300,lowpass=f=3400,astats=metadata=1:reset=5,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-" -f null - 2>/dev/null | paste - - | sed 's/.*pts_time:\([0-9.]*\).*RMS_level=\(-*[0-9.a-z]*\)/\1 \2/' > rms.txt
```
y agrupar `rms.txt` en ventanas de 0,2 s: sobre **-24 dB** es habla, bajo eso es pausa.
Overlay probado (recuadro de 360x360 arriba a la derecha, borde blanco, esquinas redondeadas, zoom lento y fundidos; **no tapa la cara** en un cuadro de 720x1280):
```
ffmpeg -i base.mp4 -loop 1 -t 2.4 -i foto.png -filter_complex "[1:v]fps=24,scale=696:696,zoompan=z='min(1+0.0012*on,1.09)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=348x348,pad=360:360:6:6:white,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(gt(abs(W/2-X),W/2-24)*gt(abs(H/2-Y),H/2-24), if(lte(hypot(24-(W/2-abs(W/2-X)),24-(H/2-abs(H/2-Y))),24),255,0),255)',fade=t=in:st=0:d=0.35:alpha=1,fade=t=out:st=2.05:d=0.35:alpha=1,setpts=PTS-STARTPTS+<T1>/TB[ov];[0:v][ov]overlay=x=326:y=80:enable='between(t,<T1>,<T2>)'[v]" -map "[v]" -map 0:a -c:v libx264 -crf 18 -preset medium -pix_fmt yuv420p -c:a copy -y final.mp4
```
La altura del recuadro depende del encuadre: con una persona en plano medio sirve `y=80`; con **dos personas** las cabezas suben, así que va en `y=36`. Siempre revisar un fotograma del resultado (`ffmpeg -ss <t> -i final.mp4 -frames:v 1 -update 1 check.jpg`) antes de entregar: el recuadro **no puede tapar la cara ni las manos**.

## 5. Texto y hashtags
Reglas de la hoja **Estrategia** (cumplirlas siempre):
- Primera línea con **"Tiny House en Puertecillo"** o el nombre del lugar.
- Cerrar con **una pregunta**.
- Link: "tinypuertecillo.cl (link en mi perfil)" en TikTok, "(link en la bio)" en Instagram.
- **TikTok: 5 hashtags** (solo conserva los 5 primeros), en orden 1 local + 2 medianos + 1 del tema + 1 amplio. **Instagram: 8.**
- Base que funciona: `#puertecillo #tinyhousechile #cabañaschile #escapadachile #tinyhouse`; en Instagram sumar `#playapuertecillo #tinypuertecillo #regiondeohiggins`.
- **Verdad:** sin vista al mar desde las cabañas (la playa está a 15 min), Matanzas 30 km, Litueche 20 km, **no decir "cerca de Pichilemu"** (70 km), sin "quedan cupos", sin precios ni porcentajes en el gancho (rinden bajo la mediana).
- Lo que mejor rinde: lugares reales cercanos con nombre; los videos del columpio dieron el doble de la mediana.

## 6. Guardar en el Drive
Drive de Tiny Puertecillo montado en **`H:`** (`G:` es ModuloLab, no usarlo). Una carpeta por publicación en cada red, con el mismo video:
```
H:\Mi unidad\Redes Sociales\Tik Tok\DD-MM-AAAA - Tema\
H:\Mi unidad\Redes Sociales\Instagram\DD-MM-AAAA - Tema\
```
Cada una con el `.mp4` y `texto.txt` (UTF-8 **con BOM**, `Out-File -Encoding utf8`, para que los emojis no se corrompan). Elegir la primera fecha libre y decírselo a Mario. Nada se publica solo: Mario sube los videos.

## Límites
- No publicar en TikTok, Instagram ni Facebook. Solo dejar el material listo en el Drive.
- No gastar créditos de Flow sin avisar cuántos quedan y para qué.
- No inventar lugares, distancias ni servicios que la Tiny no tiene.
- No mostrar ni nombrar alcohol (ver el punto del paso 0): TikTok lo castiga con eliminación y advertencia a la cuenta.
- Claude no escucha audio: decirlo siempre al entregar y pedir que Mario revise acento y lipsync.
