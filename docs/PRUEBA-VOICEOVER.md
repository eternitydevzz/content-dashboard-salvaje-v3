# Prueba con VoiceOver (unos 20 minutos)

Comprueba que la app se puede usar oyéndola, sin mirar la pantalla. La app va en **simulación**: no sale nada a internet y no gasta créditos. Los datos van a una carpeta temporal y tus datos de verdad no se tocan.

## 0. Abrir la app de prueba (Terminal, en la carpeta de Salvaje Central)
```
MCLIPS_SIMULAR=1 MCLIPS_DATOS=/tmp/maestria-voiceover MCLIPS_WHISPER_MODELOS="$PWD/datos/modelos" MCLIPS_PUERTO=4405 zsh mac/lanzar.sh
```
(`MCLIPS_WHISPER_MODELOS` solo le dice dónde está el modelo de Whisper que ya tienes, para poder transcribir; no lo cambia. Si moviste tus datos a otro disco, pon esa carpeta + `/modelos`.)
Se abre el navegador en `http://127.0.0.1:4405`. Para apagarla: Control + C en esa ventana de Terminal.

## Teclas de VoiceOver
- **Cmd + F5**: encender o apagar VoiceOver.
- **Tab** / **Mayús + Tab**: ir al siguiente / anterior botón o campo.
- **Control + Opción + flechas**: leer elemento a elemento.
- **Control + Opción + U**: rotor (lista de encabezados, enlaces y campos; cambia de lista con ← →).
- **Control + Opción + Espacio**: pulsar. **Control**: callar.

## 1. Bienvenida (crea una cuenta de prueba: email y contraseña inventados)
- [ ] Al entrar dice «Bienvenida · Salvaje Central».
- [ ] Cada campo dice su nombre («Email», «Contraseña»). Si te equivocas (contraseña corta), lee el error.
- [ ] La clave de recuperación se puede leer entera, en grupos.
- [ ] En Conexiones dice el estado de cada servicio («Conectado» o no). Pulsa «Probar» en Claude: lee el resultado.
- [ ] En «Todo listo» encuentra «Ir a Inicio».

## 2. Moverse por la app
- [ ] El primer Tab ofrece «Saltar al contenido» y lleva a la pantalla, sin pasar por el menú.
- [ ] Al cambiar de pantalla desde el menú, dice el nombre de la pantalla nueva (Vídeos, Versiones, Publicar…).
- [ ] Con el rotor (Control + Opción + U) salen los encabezados de cada pantalla, con sentido.
- [ ] El botón del tema dice qué hace («Tema: … Pulsa para cambiar a …»), y el selector de idioma se oye como «Idioma».

## 3. Un trabajo con progreso (Vídeos)
- [ ] Sube un vídeo cualquiera (ruta completa de un .mp4 de tu Mac) y pulsa «Transcribir».
- [ ] Mientras trabaja, dice el progreso (barra «Progreso del trabajo» con su porcentaje) y, al acabar, «Transcrito».

## 4. Avisos y diálogos
- [ ] En Publicar, sin elegir nada, el botón de vista previa dice que no se puede pulsar.
- [ ] Un mensaje de error o de aviso se lee solo, sin tener que buscarlo.
- [ ] En Sistema, crea una clave de mclips y pulsa «Revocar»: la pregunta de confirmación se lee entera y sus dos botones dicen qué hacen. (Contesta que no.)
- [ ] Con el menú en un cajón (ventana estrecha), **Esc** lo cierra y el foco vuelve al botón ☰.

## 5. Apuntar
Por cada casilla que falle, apunta la pantalla y qué dijo (o qué no dijo). Después dile a Claude «VoiceOver hecho» y pásale la lista. No hace falta grabar nada.
Al terminar: Cmd + F5 (apagar VoiceOver), Control + C en Terminal, y puedes borrar `/tmp/maestria-voiceover`.
