const logger = require('../utils/logger');
const { t } = require('../utils/lang');
const {
  getSetting, setSetting, allowGroup, removeGroup, STICKER_SECONDS, stickerSeconds,
} = require('../config/settings');

const options = () => ({
  '#grupos': {
    key: 'groups',
    name: t('grupos', 'groups'),
    on: t('*✅ Grupos activados*\n\nEl bot ya está habilitado en grupos.', '*✅ Groups turned on*\n\nThe bot is now enabled in groups.'),
    off: t('*✅ Grupos desactivados*\n\nEl bot dejará de responder en grupos.', '*✅ Groups turned off*\n\nThe bot will stop replying in groups.'),
    ownerNote: true,
    states: [t('Activo ✅', 'On ✅'), t('Inactivo ❌', 'Off ❌')],
    already: {
      on: t('*ⓘ Sin cambios*\n\nEl bot ya estaba activado en grupos.', '*ⓘ No changes*\n\nThe bot was already on in groups.'),
      off: t('*ⓘ Sin cambios*\n\nEl bot ya estaba desactivado en grupos.', '*ⓘ No changes*\n\nThe bot was already off in groups.'),
    },
  },
  '#privado': {
    key: 'private',
    name: t('chats privados', 'private chats'),
    on: t('*✅ Chats privados activados*\n\nEl bot ya está habilitado en chats privados.', '*✅ Private chats turned on*\n\nThe bot is now enabled in private chats.'),
    off: t('*✅ Chats privados desactivados*\n\nEl bot dejará de responder en chats privados.', '*✅ Private chats turned off*\n\nThe bot will stop replying in private chats.'),
    ownerNote: true,
    states: [t('Activo ✅', 'On ✅'), t('Inactivo ❌', 'Off ❌')],
    already: {
      on: t('*ⓘ Sin cambios*\n\nEl bot ya estaba activado en chats privados.', '*ⓘ No changes*\n\nThe bot was already on in private chats.'),
      off: t('*ⓘ Sin cambios*\n\nEl bot ya estaba desactivado en chats privados.', '*ⓘ No changes*\n\nThe bot was already off in private chats.'),
    },
  },
  '#dueño': {
    key: 'ownerEverywhere',
    name: t('acceso del dueño', 'owner access'),
    on: t('*✅ Acceso total activado*\n\nComo dueño, puedes utilizar el bot en todos los chats.', '*✅ Full access turned on*\n\nAs the owner, you can use the bot in every chat.'),
    off: t('*✅ Acceso total desactivado*\n\nEl bot tampoco te responderá en los chats donde esté desactivado, ni siquiera a los comandos de dueño.\n\n'
      + 'Tu chat privado seguirá funcionando siempre.\n\n_Para volver a activarlo:_ `#dueño on`',
    '*✅ Full access turned off*\n\nThe bot will not reply to you either in chats where it is turned off, not even to owner commands.\n\n'
      + 'Your private chat will always keep working.\n\n_To turn it back on:_ `#owner on`'),
    states: [t('En todos los chats ✅', 'In every chat ✅'), t('Solo en los chats permitidos 🔒', 'Only in allowed chats 🔒')],
    already: {
      on: t('*ⓘ Sin cambios*\n\nEl acceso total del dueño ya estaba activado.', '*ⓘ No changes*\n\nFull owner access was already on.'),
      off: t('*ⓘ Sin cambios*\n\nEl acceso total del dueño ya estaba desactivado.\n\n_Para activarlo:_ `#dueño on`', '*ⓘ No changes*\n\nFull owner access was already off.\n\n_To turn it on:_ `#owner on`'),
    },
  },
  '#limite': {
    key: 'rateLimit',
    name: t('límites', 'limits'),
    on: t('*✅ Límites activados*\n\nLos límites de comandos están habilitados.', '*✅ Limits turned on*\n\nThe command limits are enabled.'),
    off: t('*✅ Límites desactivados*\n\nLos límites de comandos se han desactivado.\n\n'
      + '*Protección del número:* se mantiene el límite de 10 comandos cada 10 s por persona.\n\n'
      + '_Para volver a activarlos:_ `#limite on`',
    '*✅ Limits turned off*\n\nThe command limits have been disabled.\n\n'
      + '*Number protection:* the limit of 10 commands every 10 s per person stays on.\n\n'
      + '_To turn them back on:_ `#limite on`'),
    states: [t('Activados ✅', 'On ✅'), t('Desactivados ❌', 'Off ❌')],
    already: {
      on: t('*ⓘ Sin cambios*\n\nLos límites de comandos ya estaban activados.', '*ⓘ No changes*\n\nThe command limits were already on.'),
      off: t('*ⓘ Sin cambios*\n\nLos límites de comandos ya estaban desactivados.\n\n_Para activarlos:_ `#limite on`', '*ⓘ No changes*\n\nThe command limits were already off.\n\n_To turn them on:_ `#limite on`'),
    },
  },
  '#s-links': {
    key: 'links',
    name: t('stickers desde links', 'stickers from links'),
    on: t('*✅ Links activados*\n\nLos usuarios pueden volver a crear stickers desde links.', '*✅ Links turned on*\n\nUsers can create stickers from links again.'),
    off: t('*✅ Links desactivados*\n\nLos usuarios ya no podrán crear stickers desde links. Como dueño, puedes seguir utilizándolos.', '*✅ Links turned off*\n\nUsers can no longer create stickers from links. As the owner, you can keep using them.'),
    states: [t('Activo ✅', 'On ✅'), t('Inactivo ❌', 'Off ❌')],
    already: {
      on: t('*ⓘ Sin cambios*\n\nLos stickers desde links ya estaban activados.', '*ⓘ No changes*\n\nStickers from links were already on.'),
      off: t('*ⓘ Sin cambios*\n\nLos stickers desde links ya estaban desactivados.', '*ⓘ No changes*\n\nStickers from links were already off.'),
    },
  },
});
const SAME_OPTION = { '#dueno': '#dueño', '#owner': '#dueño' };

function ownerNote() {
  return getSetting('ownerEverywhere') === false
    ? t('\n\nEsto también se aplica al dueño, excepto en su chat privado.', '\n\nThis also applies to the owner, except in their private chat.')
    : t(' Como dueño, puedes seguir utilizándolo.', ' As the owner, you can keep using it.');
}

function optionStatus(cmd, opt, on) {
  return [
    t(`*⚙️ Estado de ${opt.name}*`, `*⚙️ Status of ${opt.name}*`),
    t(`› Estado: ${opt.states[on ? 0 : 1]}`, `› Status: ${opt.states[on ? 0 : 1]}`),
    '',
    t(`› \`${cmd} on\` — Activar.`, `› \`${cmd} on\` — Turn on.`),
    t(`› \`${cmd} off\` — Desactivar.`, `› \`${cmd} off\` — Turn off.`),
  ].join('\n');
}

async function fetchGroups(sock) {
  const all = Object.values(await sock.groupFetchAllParticipating());
  return all
    .map((g) => ({ id: g.id, name: g.subject || t('Sin nombre', 'No name') }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}

async function listGroups(sock, reply) {
  const groups = await fetchGroups(sock);
  if (!groups.length) return reply(t('*ⓘ No hay grupos*\n\nEl bot no pertenece a ningún grupo.', '*ⓘ No groups*\n\nThe bot is not in any group.'));
  const allowed = getSetting('allowedGroups');
  const lines = groups.map((g, i) => `${i + 1}. ${g.name}${allowed.includes(g.id) ? ' ✅' : ''}`);
  let footer = allowed.length
    ? t('_✅ = Grupo permitido._\n\n› `#permitir <número>` — Habilitar un grupo.\n› `#quitar <número>` — Quitar un grupo.', '_✅ = Allowed group._\n\n› `#permitir <number>` — Allow a group.\n› `#quitar <number>` — Remove a group.')
    : t('*Estado:* Todos los grupos habilitados.\n\nUsa `#permitir <número>` para limitar el acceso a los grupos que elijas.', '*Status:* All groups enabled.\n\nUse `#permitir <number>` to limit access to the groups you choose.');
  if (getSetting('groups') === false) footer = t('*Estado:* Ningún grupo habilitado.\n\nUsa `#grupos on` para activar el bot en grupos.', '*Status:* No groups enabled.\n\nUse `#grupos on` to turn the bot on in groups.');
  return reply(['', t('╭─「 *LISTA DE GRUPOS* 」', '╭─「 *GROUP LIST* 」'), t('╰─ _Administrar acceso_', '╰─ _Manage access_'), '', ...lines, '', footer].join('\n'));
}

async function pickGroup(sock, reply, message, isGroup, arg, cmd) {
  if (!arg) {
    if (!isGroup) {
      await reply(t(`*ⓘ Selecciona un grupo*\n\n› Ejemplo: \`${cmd} 1\`\n\nConsulta los números disponibles con \`#listagrupos\`.`, `*ⓘ Choose a group*\n\n› Example: \`${cmd} 1\`\n\nCheck the available numbers with \`#listagrupos\`.`));
      return null;
    }
    const id = message.key.remoteJid;
    const found = (await fetchGroups(sock)).find((g) => g.id === id);
    return found || { id, name: t('este grupo', 'this group') };
  }
  const n = Number(arg);
  const groups = await fetchGroups(sock);
  if (!Number.isInteger(n) || n < 1 || n > groups.length) {
    await reply(t('*⚠️ Grupo no encontrado*\n\nNo existe un grupo con ese número. Consulta `#listagrupos`.', '*⚠️ Group not found*\n\nThere is no group with that number. Check `#listagrupos`.'));
    return null;
  }
  return groups[n - 1];
}

async function permit(sock, reply, message, isGroup, arg) {
  const group = await pickGroup(sock, reply, message, isGroup, arg, '#permitir');
  if (!group) return;
  const first = !getSetting('allowedGroups').length;
  if (!allowGroup(group.id)) return reply(t(`*ⓘ Sin cambios*\n\nEl grupo *${group.name}* ya estaba permitido.`, `*ⓘ No changes*\n\nThe group *${group.name}* was already allowed.`));
  return reply(first
    ? t(`*✅ Acceso restringido a un grupo*\n\n› Grupo permitido: ${group.name}\n\nEl bot dejará de responder en los demás grupos.`, `*✅ Access limited to one group*\n\n› Allowed group: ${group.name}\n\nThe bot will stop replying in the other groups.`)
    : t(`*✅ Grupo permitido*\n\n› Grupo: ${group.name}\n\nEl bot también responderá en este grupo.`, `*✅ Group allowed*\n\n› Group: ${group.name}\n\nThe bot will also reply in this group.`));
}

async function remove(sock, reply, message, isGroup, arg) {
  const group = await pickGroup(sock, reply, message, isGroup, arg, '#quitar');
  if (!group) return;
  if (!removeGroup(group.id)) return reply(t(`*ⓘ Sin cambios*\n\nEl grupo *${group.name}* no estaba en la lista de grupos permitidos.`, `*ⓘ No changes*\n\nThe group *${group.name}* was not in the list of allowed groups.`));
  return reply(getSetting('allowedGroups').length
    ? t(`*✅ Grupo deshabilitado*\n\n› Grupo: ${group.name}\n\nEl bot dejará de responder en este grupo.`, `*✅ Group disabled*\n\n› Group: ${group.name}\n\nThe bot will stop replying in this group.`)
    : t(`*✅ Grupo eliminado de la lista*\n\n› Grupo: ${group.name}\n\nNo quedan grupos seleccionados. El bot vuelve a funcionar en todos los grupos.`, `*✅ Group removed from the list*\n\n› Group: ${group.name}\n\nNo groups are selected. The bot works in all groups again.`));
}

const ADMIN_MENU_ES = [
  '',
  '╭─「 *ADMINISTRACIÓN* 」',
  '╰─ _Menú para el dueño_',
  '',
  '› *#grupos on/off*',
  '   Activar o desactivar en grupos.',
  '› *#privado on/off*',
  '   Activar o desactivar en privado.',
  '› *#listagrupos*',
  '   Consultar grupos.',
  '› *#permitir <número>*',
  '   Permitir un grupo.',
  '› *#quitar <número>*',
  '   Quitar un grupo.',
  '› *#dueño on/off* o *#owner on/off*',
  '   Usar el bot en todos los chats o solo en los permitidos.',
  '› *#limite on/off*',
  '   Activar o desactivar los límites.',
  '› *#s-links on/off*',
  '   Activar o desactivar stickers desde links.',
  '› *#paquete "nombre" "autor"*',
  '   Personalizar los stickers nuevos.',
  '› *#duracion*',
  '   Duración de stickers de video.',
  '› *#idioma es/en*',
  '   Idioma del bot (español o inglés).',
].join('\n');

const ADMIN_MENU_EN = [
  '',
  '╭─「 *ADMINISTRATION* 」',
  '╰─ _Owner menu_',
  '',
  '› *#grupos on/off*',
  '   Turn the bot on or off in groups.',
  '› *#privado on/off*',
  '   Turn the bot on or off in private chats.',
  '› *#listagrupos*',
  '   List the groups.',
  '› *#permitir <number>*',
  '   Allow a group.',
  '› *#quitar <number>*',
  '   Remove a group.',
  '› *#owner on/off*',
  '   Use the bot in every chat or only in the allowed ones.',
  '› *#limite on/off*',
  '   Turn the limits on or off.',
  '› *#s-links on/off*',
  '   Turn stickers from links on or off.',
  '› *#paquete "name" "author"*',
  '   Customize new stickers.',
  '› *#duracion*',
  '   Video sticker length.',
  '› *#language es/en*',
  '   Bot language (Spanish or English).',
].join('\n');

const MAX_PACK_TEXT = 60;

const PACK_USAGE_ES = [
  '',
  '╭─「 *PAQUETE DE STICKERS* 」',
  '╰─ _Personalización predeterminada_',
  '',
  '*Nombre y autor:*',
  '`#paquete "nombre" "autor"`',
  '_Ejemplo:_ `#paquete "Mis stickers" "Juan"`',
  '',
  '*Autor automático (nombre de quien crea el sticker):*',
  '`#paquete "Mis stickers" +n`',
  '',
  '*Sin autor:*',
  '`#paquete "Mis stickers"`',
  '',
  '*Restablecer valores predeterminados:*',
  '`#paquete reset`',
].join('\n');

const PACK_USAGE_EN = [
  '',
  '╭─「 *STICKER PACK* 」',
  '╰─ _Default customization_',
  '',
  '*Name and author:*',
  '`#paquete "name" "author"`',
  '_Example:_ `#paquete "My stickers" "John"`',
  '',
  '*Automatic author (name of whoever creates the sticker):*',
  '`#paquete "My stickers" +n`',
  '',
  '*Without an author:*',
  '`#paquete "My stickers"`',
  '',
  '*Go back to the defaults:*',
  '`#paquete reset`',
].join('\n');

const nameEmpty = () => t('*⚠️ Nombre vacío*\n\nEl nombre del paquete no puede quedar vacío.', '*⚠️ Empty name*\n\nThe pack name cannot be empty.');
const nameTooLong = () => t(`*⚠️ Nombre demasiado largo*\n\nEl nombre del paquete admite hasta ${MAX_PACK_TEXT} letras.`, `*⚠️ Name too long*\n\nThe pack name can have up to ${MAX_PACK_TEXT} letters.`);
const packSaved = (name, author) => t(`*✅ Paquete actualizado*\n\n› Paquete: ${name}\n› Autor: ${author}\n\n_Se aplicará a los stickers nuevos._`, `*✅ Pack updated*\n\n› Pack: ${name}\n› Author: ${author}\n\n_It will apply to new stickers._`);

function setPack(reply, body) {
  const rest = body.trim().slice('#paquete'.length).trim();
  if (rest.toLowerCase() === 'reset') {
    setSetting('packName', null);
    setSetting('packAuthor', null);
    return reply(t('*✅ Paquete restablecido*\n\nLos stickers nuevos volverán a utilizar el nombre del paquete y el autor predeterminados.', '*✅ Pack reset*\n\nNew stickers will use the default pack name and author again.'));
  }
  const withCreator = rest.match(/^[“"]([^“”"]+)[”"]\s+\+n\s*$/i);
  if (withCreator) {
    const name = withCreator[1].trim();
    if (!name) return reply(nameEmpty());
    if (name.length > MAX_PACK_TEXT) return reply(nameTooLong());
    setSetting('packName', name);
    setSetting('packAuthor', null);
    return reply(packSaved(name, t('nombre de quien crea el sticker.', 'name of whoever creates the sticker.')));
  }
  const onlyName = rest.match(/^[“"]([^“”"]+)[”"]\s*$/);
  if (onlyName) {
    const name = onlyName[1].trim();
    if (!name) return reply(nameEmpty());
    if (name.length > MAX_PACK_TEXT) return reply(nameTooLong());
    setSetting('packName', name);
    setSetting('packAuthor', '');
    return reply(packSaved(name, t('sin autor.', 'no author.')));
  }
  const match = rest.match(/^[“"]([^“”"]+)[”"]\s+[“"]([^“”"]+)[”"]\s*$/);
  if (!match) return reply(t(PACK_USAGE_ES, PACK_USAGE_EN));
  const [name, author] = [match[1].trim(), match[2].trim()];
  if (!name || !author) return reply(t('*⚠️ Campos vacíos*\n\nEl nombre y el autor no pueden quedar vacíos.', '*⚠️ Empty fields*\n\nThe name and the author cannot be empty.'));
  if (name.length > MAX_PACK_TEXT || author.length > MAX_PACK_TEXT) {
    return reply(t(`*⚠️ Nombre o autor demasiado largo*\n\nEl nombre y el autor admiten hasta ${MAX_PACK_TEXT} letras cada uno.`, `*⚠️ Name or author too long*\n\nThe name and the author can have up to ${MAX_PACK_TEXT} letters each.`));
  }
  setSetting('packName', name);
  setSetting('packAuthor', author);
  return reply(packSaved(name, author));
}

function durationStatus() {
  const own = stickerSeconds(true);
  const forAll = getSetting('longForAll') === true;
  return [
    '',
    t('╭─「 *DURACIÓN DE STICKERS* 」', '╭─「 *STICKER LENGTH* 」'),
    t('╰─ _Configuración de video_', '╰─ _Video settings_'),
    '',
    t('*Duración actual*', '*Current length*'),
    t(`› Dueño: hasta ${own} s.`, `› Owner: up to ${own} s.`),
    forAll
      ? t(`› Usuarios: hasta ${own} s, igual que el dueño.`, `› Users: up to ${own} s, same as the owner.`)
      : t(`› Usuarios: hasta ${STICKER_SECONDS.member} s, fijo.`, `› Users: up to ${STICKER_SECONDS.member} s, fixed.`),
    '',
    t('*Comandos disponibles*', '*Available commands*'),
    forAll
      ? t(`› \`#duracion <segundos>\` — Cambiar la duración del dueño y de los usuarios (${STICKER_SECONDS.min} a ${STICKER_SECONDS.max} s).`, `› \`#duracion <seconds>\` — Change the length for the owner and users (${STICKER_SECONDS.min} to ${STICKER_SECONDS.max} s).`)
      : t(`› \`#duracion <segundos>\` — Cambiar la duración del dueño (${STICKER_SECONDS.min} a ${STICKER_SECONDS.max} s). Los usuarios se quedan en ${STICKER_SECONDS.member} s.`, `› \`#duracion <seconds>\` — Change the length for the owner (${STICKER_SECONDS.min} to ${STICKER_SECONDS.max} s). Users stay at ${STICKER_SECONDS.member} s.`),
    forAll
      ? t(`› \`#duracion todos off\` — Regresar a los usuarios a ${STICKER_SECONDS.member} s.`, `› \`#duracion todos off\` — Set users back to ${STICKER_SECONDS.member} s.`)
      : t('› `#duracion todos on` — Dar a los usuarios la misma duración que el dueño.', '› `#duracion todos on` — Give users the same length as the owner.'),
    '',
    t('_Los stickers más largos se generan con menor calidad para no superar 1 MB._', '_Longer stickers are made with lower quality to stay under 1 MB._'),
  ].join('\n');
}

function setDuration(reply, arg, arg2) {
  if (!arg) return reply(durationStatus());
  if (arg === 'todos') {
    if (arg2 !== 'on' && arg2 !== 'off') return reply(durationStatus());
    const on = arg2 === 'on';
    if ((getSetting('longForAll') === true) === on) {
      return reply(on
        ? t(`*ⓘ Sin cambios*\n\nLos usuarios ya podían crear stickers de hasta ${stickerSeconds(false)} s, igual que el dueño.`, `*ⓘ No changes*\n\nUsers could already create stickers of up to ${stickerSeconds(false)} s, same as the owner.`)
        : t(`*ⓘ Sin cambios*\n\nLos usuarios ya tenían un límite de ${stickerSeconds(false)} s.`, `*ⓘ No changes*\n\nUsers already had a limit of ${stickerSeconds(false)} s.`));
    }
    setSetting('longForAll', on);
    return reply(on
      ? t(`*✅ Duración extendida para usuarios*\n\nLos usuarios también podrán crear stickers de video de hasta *${stickerSeconds(false)} s*.\n\n_Desde ahora, \`#duracion <segundos>\` cambia la duración del dueño y de los usuarios._\n\n_Para regresarlos a ${STICKER_SECONDS.member} s:_ \`#duracion todos off\``, `*✅ Longer stickers for users*\n\nUsers can also create video stickers of up to *${stickerSeconds(false)} s*.\n\n_From now on, \`#duracion <seconds>\` changes the length for the owner and users._\n\n_To set them back to ${STICKER_SECONDS.member} s:_ \`#duracion todos off\``)
      : t(`*✅ Duración restablecida*\n\nLos stickers de video de los usuarios vuelven a tener una duración máxima de *${stickerSeconds(false)} s*.\n\n_Para compartir la duración del dueño:_ \`#duracion todos on\``, `*✅ Length reset*\n\nUsers' video stickers are back to a maximum length of *${stickerSeconds(false)} s*.\n\n_To share the owner's length:_ \`#duracion todos on\``));
  }
  const n = /^\d+s?$/.test(arg) ? parseInt(arg, 10) : NaN;
  if (!(n >= STICKER_SECONDS.min && n <= STICKER_SECONDS.max)) {
    return reply(t(`*⚠️ Duración inválida*\n\nIntroduce un número entre ${STICKER_SECONDS.min} y ${STICKER_SECONDS.max} segundos.\n\n_Ejemplo:_ \`#duracion 20\``, `*⚠️ Invalid length*\n\nEnter a number between ${STICKER_SECONDS.min} and ${STICKER_SECONDS.max} seconds.\n\n_Example:_ \`#duracion 20\``));
  }
  setSetting('stickerSeconds', n);
  const forAll = getSetting('longForAll') === true;
  return reply([
    t('*✅ Duración actualizada*', '*✅ Length updated*'),
    '',
    t(`› Dueño: hasta ${n} s.`, `› Owner: up to ${n} s.`),
    forAll ? t(`› Usuarios: hasta ${n} s, igual que el dueño.`, `› Users: up to ${n} s, same as the owner.`) : t(`› Usuarios: hasta ${STICKER_SECONDS.member} s, sin cambios.`, `› Users: up to ${STICKER_SECONDS.member} s, no changes.`),
    ...(forAll ? [] : ['', t(`_Para dar a los usuarios los mismos ${n} s:_ \`#duracion todos on\``, `_To give users the same ${n} s:_ \`#duracion todos on\``)]),
  ].join('\n'));
}

const handler = async (message, sock, reply, isGroup, body) => {
  if (body.trim().split(/\s+/, 1)[0].toLowerCase() === '#paquete') return setPack(reply, body);
  const [cmd, arg, arg2] = body.trim().toLowerCase().split(/\s+/);
  if (cmd === '#menu-owner') return reply(t(ADMIN_MENU_ES, ADMIN_MENU_EN));
  if (cmd === '#duracion' || cmd === '#duración') return setDuration(reply, arg, arg2);
  const groupCmd = { '#listagrupos': listGroups, '#permitir': permit, '#quitar': remove }[cmd];
  if (groupCmd) {
    try {
      return await groupCmd(sock, reply, message, isGroup, arg);
    } catch (e) {
      logger.error(t(`Error en ${cmd}: ${e?.stack || e}`, `Error in ${cmd}: ${e?.stack || e}`));
      return reply(t('*❌ Error al consultar grupos*\n\nNo se pudo obtener la lista de grupos. Inténtalo de nuevo.', '*❌ Error checking groups*\n\nThe group list could not be loaded. Please try again.'));
    }
  }
  const opt = options()[SAME_OPTION[cmd] || cmd];
  if (arg === 'on' || arg === 'off') {
    if ((getSetting(opt.key) !== false) === (arg === 'on')) return reply(opt.already[arg]);
    setSetting(opt.key, arg === 'on');
    return reply(opt[arg] + (arg === 'off' && opt.ownerNote ? ownerNote() : ''));
  }
  return reply(optionStatus(cmd, opt, getSetting(opt.key) !== false));
};

module.exports = {
  command: '#grupos',
  aliases: ['#privado', '#dueño', '#dueno', '#owner', '#limite', '#s-links', '#listagrupos', '#permitir', '#quitar', '#paquete', '#duracion', '#duración', '#menu-owner'],
  ownerOnly: true,
  handler,
};
