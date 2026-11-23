(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ModulithQuizDomain = factory();
})(typeof window === 'undefined' ? this : window, () => {
  const sharedSpaces = ['living_dining', 'kitchen', 'laundry'];
  const collections = {
    esencial: { name: 'Modulith Esencial', roomSlots: 2, levels: [1], areaRange: [70, 100], investmentRange: [280000000, 400000000], spaces: [...sharedSpaces], doubleHeight: false },
    contemporanea: { name: 'Modulith Superior', roomSlots: 3, levels: [1, 2], areaRange: [100, 220], investmentRange: [400000000, 880000000], spaces: ['large_living_dining', 'kitchen', 'laundry'], doubleHeight: false },
    signature: { name: 'Modulith Insignia', roomSlots: 4, levels: [1, 2], areaRange: [220, 300], investmentRange: [880000000, 1200000000], spaces: ['double_height_social', 'large_kitchen', 'laundry', 'entertainment'], doubleHeight: true },
    custom: { name: 'A tu medida', levels: [], areaRange: null, investmentRange: null, spaces: [], doubleHeight: null }
  };
  const timingOptions = [['soon', 'Lo antes posible'], ['3_6', 'En 3 a 6 meses'], ['6_12', 'En 6 a 12 meses'], ['later', 'Más adelante']];
  const customLimits = Object.freeze({
    levels: { min: 1, max: 4 }, bedrooms: { min: 1, max: 10 },
    privateBathrooms: { min: 0, max: 12 }, socialBathrooms: { min: 0, max: 6 }, parking: { min: 0, max: 8 }
  });
  const questions = [
    { key: 'intent', customOnly: true, title: '¿Qué te gustaría hacer?', options: [['design_build', 'Diseñar y construir mi casa'], ['have_design', 'Avanzar con un diseño que ya tengo'], ['find_land', 'Encontrar el lote para mi casa'], ['explore', 'Explorar posibilidades antes de decidir']] },
    { key: 'land', title: '¿Ya tienes el lote?', options: [['owned', 'Sí, ya es mío'], ['buying', 'Estoy por comprarlo'], ['searching', 'Lo estoy buscando'], ['none', 'Aún no he empezado a buscar']] },
    { key: 'location', title: '¿Dónde estaría el proyecto?' },
    { key: 'design', customOnly: true, title: '¿Con qué cuentas para el diseño?', options: [['none', 'Voy a empezar de cero'], ['references', 'Ideas, bocetos o referencias'], ['preliminary', 'Un diseño inicial'], ['advanced', 'Un diseño arquitectónico avanzado']] },
    { key: 'topography', title: '¿Cómo es el terreno?', hint: 'Cuéntanos cómo lo ves. Esta descripción no reemplaza un estudio del terreno.', options: [
      ['flat', 'Plano', { description: 'Superficie prácticamente horizontal.', vector: 'topography-flat' }],
      ['rolling', 'Ondulado', { description: 'Cambios suaves de nivel.', vector: 'topography-rolling' }],
      ['mountainous', 'Montañoso', { description: 'Relieves y cambios de altura marcados.', vector: 'topography-mountainous' }],
      ['steep', 'Escarpado', { description: 'Desniveles pronunciados.', vector: 'topography-steep' }],
      ['unknown', 'No lo sé todavía', { description: 'Aún no conozco bien el terreno.', vector: 'topography-unknown' }]
    ] },
    { key: 'program', title: '¿Cómo imaginas tu casa?' },
    { key: 'style', title: '¿Qué estilo te atrae más?', options: [
      ['contemporary', 'Contemporáneo', { description: 'Volúmenes definidos, materiales combinados y grandes aperturas.', image: 'quiz-style-contemporary-v4' }],
      ['minimal', 'Minimalista', { description: 'Formas simples, pocos elementos y calma.', image: 'quiz-style-minimal-v3' }],
      ['warm', 'Mediterráneo y cálido', { description: 'Muros claros, arcos y una atmósfera cálida.', image: 'quiz-style-warm-v3' }],
      ['industrial', 'Industrial y sobrio', { description: 'Concreto, metal y estructura a la vista.', image: 'quiz-style-industrial-v3' }],
      ['unsure', 'Aún no lo tengo claro', { description: 'Quiero comparar distintas formas de vivir.', image: 'quiz-style-unsure-v3' }]
    ] },
    { key: 'materials', title: '¿Qué materiales te gustaría que tuvieran más presencia?', multiple: true, options: [
      ['concrete', 'Concreto aparente y superficies minerales', { description: 'Superficies continuas y una textura sobria.', image: 'quiz-material-concrete-v3' }],
      ['wood', 'Madera y tonos cálidos', { description: 'Vetas naturales y espacios acogedores.', image: 'quiz-material-wood-v3' }],
      ['stone', 'Piedra y texturas naturales', { description: 'Relieves y tonos que conectan con el lugar.', image: 'quiz-material-stone-v3' }],
      ['metal_glass', 'Metal y vidrio', { description: 'Estructura ligera, perfiles visibles y transparencia.', image: 'quiz-material-metal-glass-v4' }],
      ['unsure', 'Prefiero que el diseño lo defina', { description: 'Dejo abierta la elección. Esta opción se elige sola.', image: 'quiz-material-unsure-v3' }]
    ] }
  ];
  const blankCustom = () => ({ levels: null, bedrooms: null, study: null, privateBathrooms: null, socialBathrooms: null, parking: null, areaM2: null, socialHeight: null, kitchen: null, entertainment: null, exterior: 'unknown', otherSpaces: '' });
  const blank = () => ({ collection: '', intent: '', land: '', municipality: '', department: '', locationUnknown: false, design: '', topography: '', timing: '', configuration: '', levels: null, custom: blankCustom(), style: '', materials: [] });
  const label = (key, value) => (key === 'timing' ? timingOptions : questions.find(q => q.key === key)?.options)?.find(option => option[0] === value)?.[1] || '';
  const validEnum = (key, value) => Boolean(label(key, value));
  const count = (value, min = 0, max = 99) => Number.isInteger(value) && value >= min && value <= max;
  function adjustCustomCount(answers, key, direction) {
    if (answers.collection !== 'custom' || !Object.hasOwn(customLimits, key) || ![-1, 1].includes(direction)) throw new Error('Invalid quantity control');
    const { min, max } = customLimits[key];
    const current = answers.custom[key];
    if (current !== null && !count(current, min, max)) throw new Error('Invalid custom quantity');
    const next = current === null ? (direction > 0 ? Math.max(min, 1) : min) : current + direction;
    return { ...answers, custom: { ...answers.custom, [key]: Math.max(min, Math.min(max, next)) } };
  }
  const placeValid = value => typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 80 && /\p{L}/u.test(value);
  function selectCollection(answers, collection) {
    if (!Object.hasOwn(collections, collection)) throw new Error('Unknown collection');
    if (answers.collection === collection) return { ...answers };
    return { ...answers, collection, intent: '', design: '', configuration: '', levels: collection === 'esencial' ? 1 : null, custom: blankCustom() };
  }
  function questionsFor(answers) {
    if (!Object.hasOwn(collections, answers.collection)) return [];
    const selected = collections[answers.collection];
    return questions.filter(question => !question.customOnly || answers.collection === 'custom').map(question => {
      if (question.key !== 'program') return question;
      if (answers.collection === 'custom') return { ...question, custom: true, hint: 'Lo que aún no hayas decidido puede quedar por definir.' };
      const bedrooms = selected.roomSlots - 1;
      return {
        ...question, title: `¿Cómo prefieres los espacios de ${selected.name.replace('Modulith ', '')}?`,
        hint: answers.collection === 'esencial' ? 'Un nivel, con baño social. El estudio no lleva baño privado.' : 'Cada habitación tiene baño privado. El estudio no lleva baño privado y el baño social se mantiene.',
        groups: [
          { key: 'configuration', title: 'Habitaciones y estudio', options: [['with_study', `${bedrooms} ${bedrooms === 1 ? 'habitación' : 'habitaciones'} + estudio`], ['all_bedrooms', `${selected.roomSlots} habitaciones`]] },
          ...(selected.levels.length > 1 ? [{ key: 'levels', title: 'Niveles', options: [[1, 'Un nivel'], [2, 'Dos niveles']] }] : [])
        ]
      };
    });
  }
  function validateProgram(answers) {
    const selected = collections[answers.collection];
    if (!selected) return 'Elige una colección o A tu medida.';
    if (answers.collection !== 'custom') {
      if (!['with_study', 'all_bedrooms'].includes(answers.configuration)) return 'Elige habitaciones y estudio para continuar.';
      if (!selected.levels.includes(answers.levels)) return 'Elige uno o dos niveles para continuar.';
      return '';
    }
    const custom = answers.custom;
    if (!custom || !['unknown', 'none', 'terrace', 'deck', 'both'].includes(custom.exterior)) return 'Revisa los espacios exteriores.';
    for (const [key, { min, max }] of Object.entries(customLimits)) {
      if (custom[key] !== null && !count(custom[key], min, max)) return 'Elige una cantidad dentro de los límites indicados o déjala por definir.';
    }
    if (![null, true, false].includes(custom.study)) return 'Indica si quieres un estudio o déjalo por definir.';
    if (![null, 'normal', 'double'].includes(custom.socialHeight) || ![null, 'independent', 'open_island'].includes(custom.kitchen) || ![null, true, false].includes(custom.entertainment)) return 'Revisa las preferencias de salón-comedor, cocina y entretenimiento.';
    if (typeof custom.otherSpaces !== 'string' || custom.otherSpaces.length > 300) return 'Resume los otros espacios en un máximo de 300 caracteres.';
    return '';
  }
  function selectMaterial(current, value, selected) {
    if (!validEnum('materials', value)) return { values: [...current], error: 'Elige un material de la lista.' };
    if (!selected) return { values: current.filter(item => item !== value), error: '' };
    if (value === 'unsure') return { values: ['unsure'], error: '' };
    const values = current.filter(item => item !== 'unsure');
    if (values.includes(value)) return { values, error: '' };
    if (values.length >= 2) return { values: [...current], error: 'Puedes elegir hasta dos. Desmarca una opción para cambiarla.' };
    return { values: [...values, value], error: '' };
  }
  function validateStep(index, answers) {
    const question = questionsFor(answers)[index];
    if (!question) return 'Elige una colección o A tu medida.';
    if (question.key === 'location') return answers.locationUnknown || (placeValid(answers.municipality) && placeValid(answers.department)) ? '' : 'Escribe la ciudad o municipio y el departamento, o indica que aún no lo has definido.';
    if (question.key === 'program') return validateProgram(answers);
    if (question.key === 'materials') return Array.isArray(answers.materials) && answers.materials.length >= 1 && answers.materials.length <= 2 && new Set(answers.materials).size === answers.materials.length && answers.materials.every(value => validEnum('materials', value)) && !(answers.materials.includes('unsure') && answers.materials.length > 1) ? '' : 'Elige uno o dos materiales, o deja que el diseño lo defina.';
    return validEnum(question.key, answers[question.key]) ? '' : 'Selecciona una opción para continuar.';
  }
  function programFor(answers) {
    if (validateProgram(answers)) throw new Error('Invalid program');
    const selected = collections[answers.collection];
    const custom = answers.collection === 'custom';
    const study = custom ? answers.custom.study : answers.configuration === 'with_study';
    const bedrooms = custom ? answers.custom.bedrooms : selected.roomSlots - Number(study);
    const exteriorKinds = custom ? ({ unknown: [], none: [], terrace: ['terrace'], deck: ['deck'], both: ['terrace', 'deck'] }[answers.custom.exterior]) : answers.collection === 'signature' ? ['terrace'] : [];
    return {
        configuration: custom ? null : answers.configuration,
        levels: custom ? answers.custom.levels : answers.levels, bedrooms, study,
        bathrooms: { private: custom ? answers.custom.privateBathrooms : bedrooms, social: custom ? answers.custom.socialBathrooms : 1 },
        shared_spaces: [...selected.spaces],
        social_height: custom ? answers.custom.socialHeight : selected.doubleHeight ? 'double' : 'normal',
        double_height_social: custom ? (answers.custom.socialHeight === null ? null : answers.custom.socialHeight === 'double') : selected.doubleHeight,
        kitchen_layout: custom ? answers.custom.kitchen : null,
        entertainment: custom ? answers.custom.entertainment : selected.spaces.includes('entertainment'),
        other_requested_spaces: custom ? answers.custom.otherSpaces.trim() : '',
        parking: { requested_count: custom ? answers.custom.parking : null, area_m2: null, included_in_investment_reference: null },
        exterior_spaces: exteriorKinds.map(kind => ({ kind, source: custom ? 'user_declared' : 'collection_program', covered: null, area_m2: null, included_in_investment_reference: null })),
        exterior_preference: custom ? answers.custom.exterior : 'collection_program'
    };
  }
  function brief(answers) {
    const flow = questionsFor(answers);
    if (!flow.length || flow.some((_, index) => validateStep(index, answers)) || (answers.timing && !validEnum('timing', answers.timing))) throw new Error('Incomplete quiz');
    const selected = collections[answers.collection];
    const custom = answers.collection === 'custom';
    const project = {
      schema_version: 'modulith-house-brief-v2', collection: answers.collection, collection_name: selected.name,
      project_type: custom ? 'custom_design' : 'adaptable_predesigned',
      intent: custom ? answers.intent : null, land: answers.land,
      location: answers.locationUnknown ? null : { municipality: answers.municipality.trim(), department: answers.department.trim(), source: 'user_declared' },
      design: custom ? answers.design : null, timing: answers.timing || null,
      topography: { shape: answers.topography, source: 'user_declared', verified: false },
      program: programFor(answers),
      area: {
        convention: 'habitable-covered-v1', habitable_covered_m2: null,
        reference_range_m2: selected.areaRange ? [...selected.areaRange] : null,
        source: custom ? 'pending_estimation' : 'collection_reference',
        excluded_components: ['open_terraces', 'outdoor_decks', 'parking', 'double_height_void_second_surface']
      },
      preferences: { style: answers.style, materials: [...answers.materials], finish_specification: null },
      investment: { status: 'not_estimated', public_collection_reference: selected.investmentRange ? { currency: 'COP', min: selected.investmentRange[0], max: selected.investmentRange[1], status: 'pending_commercial_validation', scope: 'finished_house_medium_finishes_habitable_covered_only' } : null, special_components_scope: 'not_defined' },
      requested_assets: ['concept_render', 'concept_plan', 'preliminary_investment', 'initial_route']
    };
    if (validateBrief(project)) throw new Error('Inconsistent project brief');
    return project;
  }
  function validateBrief(project) {
    if (!project || !Object.hasOwn(collections, project.collection) || project.schema_version !== 'modulith-house-brief-v2') return 'Categoría o versión inválida.';
    if (project.collection === 'custom') {
      if (project.project_type !== 'custom_design' || !validEnum('intent', project.intent) || !validEnum('design', project.design)) return 'Completa la intención y el diseño previo del proyecto personalizado.';
    } else if (project.project_type !== 'adaptable_predesigned' || project.intent !== null || project.design !== null) return 'La colección debe registrarse como una vivienda prediseñada adaptable.';
    const selected = collections[project.collection];
    if (project.collection_name !== undefined && project.collection_name !== selected.name) return 'El nombre comercial no coincide con la colección.';
    const program = project.program;
    if (!program?.bathrooms || !Array.isArray(program.shared_spaces) || !Array.isArray(program.exterior_spaces) || !program.parking || !project.area || !project.investment) return 'Programa incompleto.';
    if (program.bedrooms !== null && !count(program.bedrooms, 1)) return 'Habitaciones inválidas.';
    if (program.bathrooms.private !== null && !count(program.bathrooms.private)) return 'Baños privados inválidos.';
    if (![null, true, false].includes(program.study) || (program.levels !== null && !count(program.levels, 1)) || (program.bathrooms.social !== null && !count(program.bathrooms.social))) return 'Niveles, estudio o baños sociales inválidos.';
    if (project.collection !== 'custom') {
      const withStudy = program.configuration === 'with_study';
      if (!['with_study', 'all_bedrooms'].includes(program.configuration) || program.study !== withStudy || program.bedrooms !== selected.roomSlots - Number(withStudy) || program.bathrooms.private !== program.bedrooms || program.bathrooms.social !== 1 || !selected.levels.includes(program.levels)) return 'El programa no coincide con la colección.';
      if (JSON.stringify(program.shared_spaces) !== JSON.stringify(selected.spaces) || program.double_height_social !== selected.doubleHeight || program.social_height !== (selected.doubleHeight ? 'double' : 'normal') || program.kitchen_layout !== null || program.entertainment !== selected.spaces.includes('entertainment')) return 'Los espacios base de la colección no coinciden.';
      const expectedExterior = project.collection === 'signature' ? ['terrace'] : [];
      if (JSON.stringify(program.exterior_spaces.map(space => space.kind)) !== JSON.stringify(expectedExterior) || program.other_requested_spaces !== '' || program.parking.requested_count !== null) return 'Los componentes de la colección no coinciden.';
      if (project.area.habitable_covered_m2 !== null || JSON.stringify(project.area.reference_range_m2) !== JSON.stringify(selected.areaRange)) return 'El área de colección debe conservarse como referencia, no como área definitiva.';
      const price = project.investment.public_collection_reference;
      if (!price || price.min !== selected.investmentRange[0] || price.max !== selected.investmentRange[1] || price.status !== 'pending_commercial_validation') return 'La referencia económica no coincide con la colección.';
    } else {
      if (program.configuration !== null || program.shared_spaces.length || project.area.reference_range_m2 !== null || project.investment.public_collection_reference !== null) return 'A tu medida no hereda un programa de colección.';
      const quantities = { levels: program.levels, bedrooms: program.bedrooms, privateBathrooms: program.bathrooms.private, socialBathrooms: program.bathrooms.social, parking: program.parking.requested_count };
      for (const [key, { min, max }] of Object.entries(customLimits)) if (quantities[key] !== null && !count(quantities[key], min, max)) return 'Cantidad personalizada fuera de límites.';
      if (![null, 'normal', 'double'].includes(program.social_height) || ![null, 'independent', 'open_island'].includes(program.kitchen_layout) || ![null, true, false].includes(program.entertainment) || program.double_height_social !== (program.social_height === null ? null : program.social_height === 'double')) return 'Preferencias personalizadas inconsistentes.';
      if (project.area.habitable_covered_m2 !== null || project.area.source !== 'pending_estimation') return 'El área personalizada queda pendiente de estimación fundamentada.';
    }
    if (project.topography?.source !== 'user_declared' || project.topography.verified !== false || !validEnum('topography', project.topography.shape)) return 'La topografía debe conservarse como declaración no verificada.';
    if (project.area?.convention !== 'habitable-covered-v1' || (project.area.habitable_covered_m2 !== null && (!Number.isFinite(project.area.habitable_covered_m2) || project.area.habitable_covered_m2 <= 0))) return 'Área habitable inválida.';
    if (JSON.stringify(project.area.excluded_components) !== JSON.stringify(['open_terraces', 'outdoor_decks', 'parking', 'double_height_void_second_surface'])) return 'La convención de áreas excluye componentes especiales.';
    if (program.parking.requested_count !== null && !count(program.parking.requested_count)) return 'Parqueaderos inválidos.';
    if (program.parking.included_in_investment_reference !== null || program.exterior_spaces.some(space => !['terrace', 'deck'].includes(space.kind) || space.included_in_investment_reference !== null)) return 'No se puede suponer inclusión económica de componentes especiales.';
    if (project.investment.status !== 'not_estimated' || project.investment.special_components_scope !== 'not_defined') return 'La inversión aún no está estimada.';
    return '';
  }
  function result(answers) {
    const project = brief(answers);
    const program = project.program;
    let stage = 'Tu proyecto está en etapa de definición.';
    let steps = ['Escribe los espacios y prioridades que quieres conservar.', 'Reúne información de los lotes que te interesan para revisar sus condiciones.', 'Separa lo que destinarías al lote y a la vivienda antes de cerrar un diseño.'];
    if (project.land === 'owned' && project.project_type === 'adaptable_predesigned') {
      stage = 'Tu proyecto está en etapa de adaptación.';
      steps = ['Reúne los documentos del lote.', 'Revisa cómo se adapta la colección que elegiste a las condiciones del terreno.', 'Define el alcance antes de preparar la inversión y el cronograma.'];
    } else if (project.land === 'owned') {
      stage = ['preliminary', 'advanced'].includes(project.design) ? 'Tu proyecto está en etapa de preparación.' : 'Tu proyecto está en etapa de diseño.';
      steps = ['Reúne los documentos del lote y los diseños o referencias que ya tienes.', 'Revisa el programa y las condiciones del terreno con los profesionales del proyecto.', 'Define el alcance antes de desarrollar diseño, inversión y cronograma.'];
    } else if (project.land === 'buying') steps = ['Reúne la información del lote que estás comprando.', 'Revisa si sus condiciones responden al programa que imaginas.', 'Aclara las dudas sobre el terreno antes de comprometer el diseño.'];
    if (project.intent === 'have_design' || ['preliminary', 'advanced'].includes(project.design)) steps[0] = 'Reúne tu diseño y sus documentos para revisar cómo encajan con el programa y el lote.';
    const singular = { niveles: 'nivel', habitaciones: 'habitación', 'baños privados': 'baño privado', 'baños sociales': 'baño social' };
    const numberLabel = (value, unit) => value === null ? `${unit} por definir` : `${value} ${value === 1 ? singular[unit] : unit}`;
    const place = project.location ? `${project.location.municipality}, ${project.location.department}` : 'Ubicación por definir';
    const materialLabels = project.preferences.materials.map(value => label('materials', value)).join(' + ');
    const areaLabel = project.area.habitable_covered_m2 === null ? 'Pendiente de estimación' : `${project.area.habitable_covered_m2} m² habitables cubiertos`;
    const programLabels = [numberLabel(program.levels, 'niveles'), numberLabel(program.bedrooms, 'habitaciones'), program.study === null ? 'Estudio por definir' : program.study ? 'Con estudio' : 'Sin estudio'];
    const profile = [
      ['Tu elección', project.collection_name],
      ...(project.intent === null ? [] : [['Tu idea', label('intent', project.intent)]]),
      ['Ubicación', place], ['Lote', label('land', project.land)],
      ...(project.design === null ? [] : [['Diseño actual', label('design', project.design)]]),
      ['Topografía declarada', `${label('topography', project.topography.shape)} · sin verificar`],
      ['Niveles', programLabels[0]], ['Habitaciones', programLabels[1]], ['Estudio', programLabels[2]],
      ['Baños privados', numberLabel(program.bathrooms.private, 'baños privados')], ['Baños sociales', numberLabel(program.bathrooms.social, 'baños sociales')],
      ['Parqueaderos solicitados', program.parking.requested_count === null ? 'Por definir; alcance no incluido automáticamente' : String(program.parking.requested_count)],
      ['Área habitable cubierta', areaLabel], ['Espacios exteriores', program.exterior_spaces.length ? program.exterior_spaces.map(space => space.kind === 'terrace' ? 'Terraza' : 'Deck').join(' + ') + ' · alcance por definir' : project.collection === 'custom' && program.exterior_preference === 'none' ? 'No solicitados' : 'Por definir'],
      ['Estilo', label('style', project.preferences.style)], ['Materiales', materialLabels]
    ];
    profile.push(['Salón-comedor', program.social_height === null ? 'Altura por definir' : program.social_height === 'double' ? 'Doble altura' : 'Altura normal']);
    profile.push(['Cocina', program.kitchen_layout === null ? 'Distribución por definir' : program.kitchen_layout === 'open_island' ? 'Abierta con isla' : 'Independiente']);
    profile.push(['Centro de entretenimiento', program.entertainment === null ? 'Por definir' : program.entertainment ? 'Sí' : 'No']);
    if (program.other_requested_spaces) profile.push(['Otros espacios solicitados', program.other_requested_spaces]);
    if (project.timing) profile.push(['Cuándo empezar', label('timing', project.timing)]);
    return {
      project, stage, steps, profile,
      proposal: { title: 'Así imaginamos tu proyecto.' },
      context: [
        project.collection_name,
        project.preferences.style !== 'unsure' && label('style', project.preferences.style),
        !project.preferences.materials.includes('unsure') && materialLabels,
        program.levels !== null && programLabels[0],
        program.bedrooms !== null && programLabels[1],
        program.study === true && programLabels[2]
      ].filter(Boolean).join(' · '),
      deliverables: project.requested_assets.map(kind => ({ kind, status: 'not_generated', project_schema_version: project.schema_version, collection: project.collection }))
    };
  }
  function validateContact(contact) {
    const errors = {};
    const name = (contact.name || '').trim();
    const email = (contact.email || '').trim();
    const phone = (contact.whatsapp || '').replace(/[\s()-]/g, '');
    if (!name || name.length > 80) errors.name = 'Escribe tu nombre, con un máximo de 80 caracteres.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.includes('..') || email.length > 254) errors.email = 'Escribe un correo válido. Por ejemplo: nombre@dominio.com.';
    if (!/^\+[1-9]\d{7,14}$/.test(phone) || (phone.startsWith('+57') && !/^\+57\d{10}$/.test(phone))) errors.whatsapp = 'Escribe un teléfono con indicativo y número completo. En Colombia: +57 y 10 dígitos.';
    for (const [key, title] of [['municipality', 'la ciudad o municipio'], ['department', 'el departamento']]) if (!placeValid(contact[key])) errors[key] = `Escribe ${title}, con un máximo de 80 caracteres.`;
    if (contact.authorization !== true) errors.authorization = 'Marca la autorización de tratamiento de datos para continuar.';
    if (contact.timing && !validEnum('timing', contact.timing)) errors.timing = 'Elige un plazo de la lista o déjalo sin definir.';
    return errors;
  }
  function proposalRequest(answers, contact, config, attemptId) {
    if (Object.keys(validateContact(contact)).length) throw new Error('Invalid contact');
    const project = brief({ ...answers, timing: contact.timing || answers.timing || '' });
    project.location = { municipality: contact.municipality.trim(), department: contact.department.trim(), source: 'contact_confirmed' };
    return { schema_version: 'modulith-proposal-request-v2', attempt_id: attemptId, brief: project, contact: { name: contact.name.trim(), email: contact.email.trim(), whatsapp: contact.whatsapp.replace(/[\s()-]/g, '') }, consent: { authorized: true, version: config.consentVersion } };
  }
  // Legacy contact mapping is only a prepared contract; it is never transmitted.
  function payload(answers, contact, _route, config, attemptId) {
    const request = proposalRequest(answers, contact, config, attemptId);
    return { ...request.contact, municipality: request.brief.location.municipality, department: request.brief.location.department, authorization: true, form_version: config.formVersion, consent_version: config.consentVersion, attempt_id: attemptId, project: request.brief };
  }
  return { collections, questions, timingOptions, customLimits, adjustCustomCount, blank, selectCollection, questionsFor, label, validateStep, validateProgram, programFor, validateBrief, selectMaterial, result, brief, proposalRequest, validateContact, payload };
});
