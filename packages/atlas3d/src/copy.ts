import type { AtlasKind, AtlasLocale, AtlasMode, AtlasReviewState } from './contract.ts';

interface Copy {
  search: string; searchLoading: string; searchEmpty: string; searchError: string;
  coordinateSystem: string; address: string; overview: string; browse: string;
  records: string; minerals: string; varieties: string; pending: string; zoom: string;
  zoomIn: string; zoomOut: string; reset: string; loading: string; noCatalogue: string;
  requestError: string; retry: string; unavailable: string; empty: string;
  noPosition: string; earlier: string; later: string; active: string; formula: string;
  profile: string; structure: string; openStructure: string; closeStructure: string; cif: string; baseStructure: string;
  reviewModel: string; photo: string; relations: string; noRelations: string; relationMembers: string;
  chemical: string; structural: string; other: string; modes: Record<AtlasMode, string>;
  locale: string; legend: string; choose: string; viewOptions: string; navigationHelp: string;
  imaOverlay: string; imaSearch: string; imaClear: string; imaMembers: string; imaMember: string;
  imaInArea: string; mineralAddresses: string; imaRoute: string; noImaRoute: string;
  statuses: Record<AtlasReviewState, string>;
}

export const atlasCopy: Record<AtlasLocale, Copy> = {
  ru: {
    search: 'Поиск по названию', searchLoading: 'Ищем…', searchEmpty: 'Совпадений нет', searchError: 'Поиск недоступен',
    coordinateSystem: 'Система координат', address: 'Минералогический адрес', overview: 'Весь атлас', browse: 'В этой области',
    records: 'записей', minerals: 'видов', varieties: 'разновидностей', pending: 'на проверке', zoom: 'Управление камерой',
    zoomIn: 'Приблизить', zoomOut: 'Отдалить', reset: 'Общий ракурс', loading: 'Загружаем каталог…',
    noCatalogue: 'Подключите проекцию каталога Mineralia.', requestError: 'Не удалось загрузить данные Atlas.', retry: 'Повторить',
    unavailable: '3D недоступно. Откройте нужный раздел в списке.', empty: 'Здесь нет дочерних записей.',
    noPosition: 'В этом слое у записей пока нет опубликованного адреса.', earlier: 'Предыдущая страница', later: 'Следующая страница',
    active: 'Текущий раздел', formula: 'Формула', profile: 'Научная карточка', structure: 'Кристаллическая структура',
    openStructure: 'Открыть 3D', closeStructure: 'Закрыть 3D', cif: 'Скачать CIF', baseStructure: 'Модель базового минерала',
    reviewModel: 'Модель с отметкой научной проверки', photo: 'Фотография минерала', relations: 'Научные связи',
    noRelations: 'Опубликованных связей для этой записи нет.', relationMembers: 'Связанные записи',
    chemical: 'Химические', structural: 'Структурные', other: 'Другие', modes: { map: 'Карта', globe: 'Глобус', tree: 'Дерево', universe: 'Вселенная' },
    locale: 'Язык', legend: 'Обозначения', choose: 'Выберите область или найдите минерал по названию.',
    viewOptions: 'Вид атласа', navigationHelp: 'Вращайте сцену перетаскиванием. Приближайте, чтобы открыть следующий уровень.',
    imaOverlay: 'Подсветка IMA', imaSearch: 'Группа IMA или минерал', imaClear: 'Снять подсветку IMA',
    imaMembers: 'Участники IMA', imaMember: 'Участник группы IMA', imaInArea: 'Участники IMA в этой области',
    mineralAddresses: 'Адреса минерала', imaRoute: 'Путь IMA', noImaRoute: 'Адрес IMA не опубликован',
    statuses: { pending: 'Ожидает проверки', 'in-review': 'На проверке', deferred: 'Отложено' },
  },
  de: {
    search: 'Nach Namen suchen', searchLoading: 'Suche läuft…', searchEmpty: 'Keine Treffer', searchError: 'Suche nicht verfügbar',
    coordinateSystem: 'Koordinatensystem', address: 'Mineralogische Adresse', overview: 'Gesamter Atlas', browse: 'In diesem Bereich',
    records: 'Einträge', minerals: 'Mineralarten', varieties: 'Varietäten', pending: 'zu prüfen', zoom: 'Kamerasteuerung',
    zoomIn: 'Vergrößern', zoomOut: 'Verkleinern', reset: 'Gesamtansicht', loading: 'Katalog wird geladen…',
    noCatalogue: 'Verbinden Sie die Katalogprojektion von Mineralia.', requestError: 'Atlas-Daten konnten nicht geladen werden.', retry: 'Erneut versuchen',
    unavailable: '3D ist nicht verfügbar. Öffnen Sie den gewünschten Bereich in der Liste.', empty: 'Hier gibt es keine untergeordneten Einträge.',
    noPosition: 'Für diese Einträge ist in dieser Ebene noch keine Adresse veröffentlicht.', earlier: 'Vorherige Seite', later: 'Nächste Seite',
    active: 'Aktueller Bereich', formula: 'Formel', profile: 'Wissenschaftliches Profil', structure: 'Kristallstruktur',
    openStructure: '3D öffnen', closeStructure: '3D schließen', cif: 'CIF herunterladen', baseStructure: 'Struktur des Basisminerals',
    reviewModel: 'Modell mit wissenschaftlichem Prüfhinweis', photo: 'Mineralfoto', relations: 'Wissenschaftliche Beziehungen',
    noRelations: 'Für diesen Eintrag sind keine Beziehungen veröffentlicht.', relationMembers: 'Verknüpfte Einträge',
    chemical: 'Chemisch', structural: 'Strukturell', other: 'Weitere', modes: { map: 'Karte', globe: 'Globus', tree: 'Baum', universe: 'Universum' },
    locale: 'Sprache', legend: 'Legende', choose: 'Wählen Sie einen Bereich oder suchen Sie nach einem Mineralnamen.',
    viewOptions: 'Atlasansicht', navigationHelp: 'Ziehen zum Drehen. Beim Hineinzoomen öffnet sich die nächste Ebene.',
    imaOverlay: 'IMA hervorheben', imaSearch: 'IMA-Gruppe oder Mineral', imaClear: 'IMA-Hervorhebung entfernen',
    imaMembers: 'IMA-Mitglieder', imaMember: 'Mitglied der IMA-Gruppe', imaInArea: 'IMA-Mitglieder in diesem Bereich',
    mineralAddresses: 'Adressen des Minerals', imaRoute: 'IMA-Pfad', noImaRoute: 'Keine veröffentlichte IMA-Adresse',
    statuses: { pending: 'Prüfung ausstehend', 'in-review': 'In Prüfung', deferred: 'Zurückgestellt' },
  },
  en: {
    search: 'Search by name', searchLoading: 'Searching…', searchEmpty: 'No matches', searchError: 'Search unavailable',
    coordinateSystem: 'Coordinate system', address: 'Mineralogical address', overview: 'Whole atlas', browse: 'In this area',
    records: 'records', minerals: 'species', varieties: 'varieties', pending: 'awaiting review', zoom: 'Camera controls',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', reset: 'Overview angle', loading: 'Loading catalogue…',
    noCatalogue: 'Connect the Mineralia catalogue projection.', requestError: 'Atlas data could not be loaded.', retry: 'Try again',
    unavailable: '3D is unavailable. Open an area from the list.', empty: 'There are no child records here.',
    noPosition: 'These records have no published address in this layer yet.', earlier: 'Previous page', later: 'Next page',
    active: 'Current area', formula: 'Formula', profile: 'Scientific profile', structure: 'Crystal structure',
    openStructure: 'Open 3D', closeStructure: 'Close 3D', cif: 'Download CIF', baseStructure: 'Structure of the base mineral',
    reviewModel: 'Model with a scientific review note', photo: 'Mineral photograph', relations: 'Scientific relationships',
    noRelations: 'There are no published relationships for this record.', relationMembers: 'Related records',
    chemical: 'Chemical', structural: 'Structural', other: 'Other', modes: { map: 'Map', globe: 'Globe', tree: 'Tree', universe: 'Universe' },
    locale: 'Language', legend: 'Legend', choose: 'Choose an area or find a mineral by name.',
    viewOptions: 'Atlas view', navigationHelp: 'Drag to rotate. Zoom in to reveal the next level.',
    imaOverlay: 'Highlight IMA', imaSearch: 'IMA group or mineral', imaClear: 'Clear IMA highlight',
    imaMembers: 'IMA members', imaMember: 'Member of the IMA group', imaInArea: 'IMA members in this area',
    mineralAddresses: 'Mineral addresses', imaRoute: 'IMA path', noImaRoute: 'No published IMA address',
    statuses: { pending: 'Awaiting review', 'in-review': 'In review', deferred: 'Deferred' },
  },
};

export const kindCopy: Record<AtlasLocale, Record<AtlasKind, string>> = {
  ru: {
    class: 'Класс', division: 'Раздел', subdivision: 'Подраздел', family: 'Семейство', supergroup: 'Супергруппа',
    group: 'Группа', subgroup: 'Подгруппа', mineral: 'Минеральный вид', variety: 'Разновидность', pending: 'На проверке', unplaced: 'Без позиции',
  },
  de: {
    class: 'Klasse', division: 'Abteilung', subdivision: 'Unterabteilung', family: 'Familie', supergroup: 'Supergruppe',
    group: 'Gruppe', subgroup: 'Untergruppe', mineral: 'Mineralart', variety: 'Varietät', pending: 'Zu prüfen', unplaced: 'Ohne Zuordnung',
  },
  en: {
    class: 'Class', division: 'Division', subdivision: 'Subdivision', family: 'Family', supergroup: 'Supergroup',
    group: 'Group', subgroup: 'Subgroup', mineral: 'Mineral species', variety: 'Variety', pending: 'Awaiting review', unplaced: 'Unplaced',
  },
};

const relationTypes: Record<string, { ru: string; en: string }> = {
  'Mischkristall-/Solid-Solution-Serie': { ru: 'Ряд твёрдых растворов', en: 'Solid solution series' },
  'Polymorphiebeziehung': { ru: 'Полиморфизм', en: 'Polymorphism' },
  'isostrukturelle Beziehung': { ru: 'Изоструктурная связь', en: 'Isostructural relationship' },
  'Isotypiereihe': { ru: 'Изотипический ряд', en: 'Isotypic series' },
  'Strukturtyp': { ru: 'Структурный тип', en: 'Structure type' },
  'Topologiegruppe': { ru: 'Топологическая группа', en: 'Topology group' },
  'Homologenreihe': { ru: 'Гомологический ряд', en: 'Homologous series' },
  'Analogbeziehung': { ru: 'Связь по аналогии', en: 'Analogue relationship' },
  'andere wissenschaftliche Beziehung': { ru: 'Другая научная связь', en: 'Other scientific relationship' },
};

export function relationName(type: string, locale: AtlasLocale) {
  return locale === 'de' ? type : relationTypes[type]?.[locale] || type;
}
