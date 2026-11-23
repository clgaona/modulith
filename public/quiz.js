(() => {
  const section = document.querySelector('#empieza');
  const domain = window.ModulithQuizDomain;
  const config = window.MODULITH_QUIZ_CONFIG;
  if (!section || !domain || !config || !window.ModulithQuizTransport) return;
  const byId = id => document.getElementById(id);
  const transport = window.ModulithQuizTransport.create();
  let answers = domain.blank();
  const panes = [...section.querySelectorAll('[data-quiz-pane]')];
  const contactForm = byId('quiz-contact');
  const errorIds = { name: 'quiz-name-error', email: 'quiz-email-error', whatsapp: 'quiz-whatsapp-error', municipality: 'quiz-contact-city-error', department: 'quiz-contact-department-error', authorization: 'quiz-consent-error', timing: 'quiz-timing-error' };
  const inputIds = { name: 'quiz-name', email: 'quiz-email', whatsapp: 'quiz-whatsapp', municipality: 'quiz-contact-city', department: 'quiz-contact-department', authorization: 'quiz-consent', timing: 'quiz-timing' };
  let index = 0;
  let busy = false;
  let attemptId = null;
  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  function show(view, focusId) {
    section.dataset.quizView = view;
    panes.forEach(pane => { pane.hidden = pane.dataset.quizPane !== view; pane.classList.remove('is-entering'); });
    panes.find(item => item.dataset.quizPane === view).classList.add('is-entering');
    window.requestAnimationFrame(() => {
      section.scrollIntoView({ behavior: 'instant' });
      if (focusId) byId(focusId).focus({ preventScroll: true });
    });
  }
  function locationField(id, title, value, onInput) {
    const field = node('div', undefined, 'quiz-form-field');
    const label = node('label', title);
    label.htmlFor = id;
    const input = node('input');
    Object.assign(input, { id, type: 'text', value, maxLength: 80, required: !answers.locationUnknown, disabled: answers.locationUnknown });
    input.setAttribute('autocomplete', id.endsWith('city') ? 'address-level2' : 'address-level1');
    input.setAttribute('aria-describedby', 'quiz-question-error');
    input.addEventListener('input', () => onInput(input.value));
    field.append(label, input);
    return field;
  }
  function selectField(key, title, values, current, onChange, custom = false) {
    const field = node('div', undefined, custom ? 'quiz-custom-field' : 'quiz-form-field quiz-program-field');
    const label = node('label', title);
    label.htmlFor = `quiz-${key}`;
    const select = node('select');
    Object.assign(select, { id: label.htmlFor, name: key, required: !custom });
    select.setAttribute('aria-describedby', 'quiz-question-error');
    values.forEach(([value, text]) => {
      const option = node('option', text);
      option.value = String(value);
      select.append(option);
    });
    select.value = current === null ? '' : String(current);
    select.addEventListener('change', () => { onChange(select.value); byId('quiz-question-error').hidden = true; updateProgramSummary(); });
    field.append(label, select);
    return field;
  }
  function updateProgramSummary() {
    const summary = byId('quiz-program-summary');
    if (!summary) return;
    const error = domain.validateProgram(answers);
    if (error) { summary.textContent = ''; return; }
    const program = domain.programFor(answers);
    const parts = [program.bedrooms === null ? 'Habitaciones por definir' : `${program.bedrooms} ${program.bedrooms === 1 ? 'habitación' : 'habitaciones'}`, program.study === null ? 'Estudio por definir' : program.study ? 'con estudio' : 'sin estudio', program.bathrooms.private === null ? 'Baños privados por definir' : `${program.bathrooms.private} ${program.bathrooms.private === 1 ? 'baño privado' : 'baños privados'}`, program.bathrooms.social === null ? 'Baños sociales por definir' : `${program.bathrooms.social} baño${program.bathrooms.social === 1 ? '' : 's'} social${program.bathrooms.social === 1 ? '' : 'es'}`];
    summary.textContent = parts.join(' · ');
  }
  function quantityField(key, title) {
    const { min, max } = domain.customLimits[key];
    const field = node('div', undefined, 'quiz-custom-field quiz-counter-field');
    const label = node('div', undefined, 'quiz-counter-label');
    label.id = `quiz-custom-${key}-label`;
    label.append(node('span', title), node('small', `${min}–${max}`));
    const controls = node('div', undefined, 'quiz-counter');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-labelledby', label.id);
    const decrease = node('button', '−');
    const increase = node('button', '+');
    const output = node('output');
    output.id = `quiz-custom-${key}`;
    output.setAttribute('aria-live', 'polite');
    for (const [button, action, direction] of [[decrease, 'Disminuir', -1], [increase, 'Aumentar', 1]]) {
      button.type = 'button';
      button.setAttribute('aria-label', `${action} ${title.toLowerCase()}`);
      button.addEventListener('click', () => {
        answers = domain.adjustCustomCount(answers, key, direction);
        refresh();
        byId('quiz-question-error').hidden = true;
        updateProgramSummary();
      });
    }
    function refresh() {
      const value = answers.custom[key];
      output.textContent = value === null ? 'Por definir' : String(value);
      output.classList.toggle('is-pending', value === null);
      decrease.disabled = value === null || value <= min;
      increase.disabled = value !== null && value >= max;
    }
    refresh();
    controls.append(decrease, output, increase);
    field.append(label, controls);
    return field;
  }
  function preferenceField(key, title, values) {
    const field = node('fieldset', undefined, 'quiz-custom-choice');
    field.append(node('legend', title));
    const choices = node('div');
    for (const [value, text] of values) {
      const label = node('label');
      const input = node('input');
      Object.assign(input, { type: 'radio', name: `custom-${key}`, value: String(value), checked: answers.custom[key] === value });
      input.addEventListener('change', () => { answers.custom[key] = value; updateProgramSummary(); });
      label.append(input, node('span', text));
      choices.append(label);
    }
    field.append(choices);
    return field;
  }
  function renderProgram(question, options) {
    if (question.custom) {
      for (const [key, title] of [['levels', 'Niveles'], ['bedrooms', 'Habitaciones'], ['privateBathrooms', 'Baños privados'], ['socialBathrooms', 'Baños sociales'], ['parking', 'Parqueaderos']]) options.append(quantityField(key, title));
      options.append(
        preferenceField('socialHeight', 'Salón-comedor', [['normal', 'Altura normal'], ['double', 'Doble altura']]),
        preferenceField('kitchen', 'Cocina', [['independent', 'Independiente'], ['open_island', 'Abierta con isla']]),
        preferenceField('entertainment', 'Centro de entretenimiento', [[true, 'Sí'], [false, 'No']]),
        preferenceField('study', 'Estudio', [[true, 'Sí'], [false, 'No']])
      );
      options.append(selectField('custom-exterior', 'Espacios exteriores', [['unknown', 'Por definir'], ['none', 'No por ahora'], ['terrace', 'Terraza'], ['deck', 'Deck'], ['both', 'Terraza y deck']], answers.custom.exterior, value => { answers.custom.exterior = value; }, true));
      const field = node('div', undefined, 'quiz-form-field quiz-custom-notes');
      const label = node('label', 'Otros espacios que tienes en mente (opcional)');
      label.htmlFor = 'quiz-custom-spaces';
      const input = node('textarea');
      Object.assign(input, { id: label.htmlFor, maxLength: 300, rows: 2, value: answers.custom.otherSpaces });
      input.addEventListener('input', () => { answers.custom.otherSpaces = input.value; });
      field.append(label, input);
      options.append(field);
    } else {
      question.groups.forEach(group => options.append(selectField(group.key, group.title, [['', 'Elige una opción'], ...group.options], answers[group.key], value => { answers[group.key] = group.key === 'levels' ? (value ? Number(value) : null) : value; })));
    }
    const summary = node('p', undefined, 'quiz-program-summary');
    summary.id = 'quiz-program-summary';
    summary.setAttribute('role', 'status');
    options.append(summary);
    updateProgramSummary();
  }
  function renderQuestion() {
    const flow = domain.questionsFor(answers);
    const question = flow[index];
    byId('quiz-question').textContent = question.title;
    byId('quiz-collection-name').textContent = domain.collections[answers.collection].name;
    byId('quiz-step-count').textContent = `Pregunta ${index + 1} de ${flow.length}`;
    byId('quiz-progress').value = index + 1;
    byId('quiz-progress').max = flow.length;
    byId('quiz-question-error').hidden = true;
    const options = byId('quiz-options');
    options.replaceChildren();
    if (question.hint) {
      const hint = node('p', question.hint, 'quiz-material-hint');
      hint.id = 'quiz-question-hint';
      options.append(hint);
    }
    if (question.key === 'program') renderProgram(question, options);
    else if (question.key === 'location') {
      const grid = node('div', undefined, 'quiz-location-grid');
      grid.append(locationField('quiz-city', 'Ciudad o municipio', answers.municipality, value => { answers.municipality = value; }), locationField('quiz-department', 'Departamento', answers.department, value => { answers.department = value; }));
      const unknown = node('label', undefined, 'quiz-location-unknown');
      const checkbox = node('input');
      Object.assign(checkbox, { type: 'checkbox', checked: answers.locationUnknown });
      checkbox.addEventListener('change', () => {
        answers.locationUnknown = checkbox.checked;
        grid.querySelectorAll('input').forEach(input => { input.disabled = checkbox.checked; input.required = !checkbox.checked; });
      });
      unknown.append(checkbox, node('span', 'Aún no lo he definido'));
      options.append(grid, unknown);
    } else {
      if (question.multiple) {
        const hint = node('p', 'Puedes elegir hasta dos.', 'quiz-material-hint');
        hint.id = 'quiz-material-hint';
        hint.setAttribute('role', 'status');
        options.append(hint);
      }
      question.options.forEach(([value, text, reference]) => {
        const label = node('label', undefined, 'quiz-option');
        const input = node('input');
        Object.assign(input, { type: question.multiple ? 'checkbox' : 'radio', name: question.key, value, checked: question.multiple ? answers.materials.includes(value) : answers[question.key] === value, required: !question.multiple });
        input.setAttribute('aria-describedby', 'quiz-question-error');
        input.addEventListener('change', () => {
          if (question.multiple) {
            const selection = domain.selectMaterial(answers.materials, value, input.checked);
            answers.materials = selection.values;
            options.querySelectorAll('input').forEach(option => { option.checked = answers.materials.includes(option.value); });
            byId('quiz-material-hint').textContent = selection.error || (answers.materials.includes('unsure') ? 'El diseño definirá los materiales.' : `Puedes elegir hasta dos. ${answers.materials.length} de 2 seleccionados.`);
            byId('quiz-question-error').hidden = !selection.error;
            byId('quiz-question-error').textContent = selection.error;
          } else { answers[question.key] = value; byId('quiz-question-error').hidden = true; }
        });
        if (reference) {
          label.classList.add('quiz-option-visual');
          const copy = node('span', undefined, 'quiz-option-copy');
          const title = node('span', text, 'quiz-option-title');
          title.id = `quiz-${question.key}-${value}-title`;
          const description = node('span', reference.description, 'quiz-option-description');
          description.id = `quiz-${question.key}-${value}-description`;
          input.setAttribute('aria-labelledby', title.id);
          input.setAttribute('aria-describedby', `${description.id} ${question.multiple ? 'quiz-material-hint ' : ''}quiz-question-error`);
          const image = node('img', undefined, 'quiz-option-image');
          if (reference.vector) {
            label.classList.add('quiz-option-topography');
            Object.assign(image, { src: `assets/${reference.vector}.svg`, alt: '', width: 240, height: 120, decoding: 'async' });
          } else {
            Object.assign(image, { src: `assets/${reference.image}.webp`, alt: '', width: 432, height: 288, decoding: 'async' });
            image.srcset = `assets/${reference.image}-small.webp 256w, assets/${reference.image}.webp 432w`;
            image.sizes = '(max-width: 700px) 116px, 216px';
          }
          copy.append(title, description);
          label.append(input, copy, image);
        } else label.append(input, node('span', text));
        options.append(label);
      });
      if (question.options.some(option => option[2]?.image)) options.append(node('p', 'Referencias conceptuales generadas con IA, no obras de Modulith.', 'quiz-reference-note'));
    }
    const backLabel = index === 0 ? 'Volver a las colecciones' : 'Pregunta anterior';
    byId('quiz-back').setAttribute('aria-label', backLabel);
    byId('quiz-back').title = backLabel;
    byId('quiz-next').firstElementChild.textContent = index === flow.length - 1 ? 'Ver mi síntesis' : 'Continuar';
    show('question', 'quiz-question');
  }
  function renderResult() {
    const route = domain.result(answers);
    byId('quiz-result-title').textContent = route.proposal.title;
    byId('quiz-result-context').textContent = route.context;
    byId('quiz-concept-summary').textContent = route.proposal.summary;
    byId('quiz-result-profile').replaceChildren(...route.profile.map(([title, value]) => {
      const entry = node('div');
      entry.append(node('dt', title), node('dd', value));
      return entry;
    }));
    section.querySelectorAll('[data-concept-slot]').forEach(slot => { slot.dataset.projectCollection = route.project.collection; slot.dataset.projectSchema = route.project.schema_version; });
    byId('quiz-investment-context').textContent = route.project.investment.public_collection_reference ? 'La referencia de esta colección es orientativa. La inversión de tu proyecto sigue pendiente de estimar según su alcance y terreno.' : 'La inversión se revisará con el programa, el área y las características que elegiste.';
    show('result', 'quiz-result-title');
  }
  const collectionLinks = [...section.querySelectorAll('[data-collection-choice]')];
  function openCollection(link) {
    answers = domain.selectCollection(answers, link.dataset.collectionChoice);
    collectionLinks.forEach(choice => choice.toggleAttribute('data-selected', choice === link));
    byId('quiz-consent').checked = false;
    attemptId = null;
    index = 0;
    renderQuestion();
  }
  collectionLinks.forEach(link => link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openCollection(link);
  }));
  byId('quiz-back').addEventListener('click', () => { if (index === 0) show('start', 'quiz-title'); else { index--; renderQuestion(); } });
  byId('quiz-questions').addEventListener('submit', event => {
    event.preventDefault();
    const invalid = byId('quiz-options').querySelector('input:invalid, select:invalid, textarea:invalid');
    const error = domain.validateStep(index, answers) || (invalid ? 'Revisa el valor del campo señalado para continuar.' : '');
    if (error) {
      byId('quiz-question-error').textContent = error;
      byId('quiz-question-error').hidden = false;
      (invalid || byId('quiz-options').querySelector('input:not(:disabled), select'))?.focus();
      return;
    }
    if (index === domain.questionsFor(answers).length - 1) renderResult();
    else { index++; renderQuestion(); }
  });
  byId('quiz-edit').addEventListener('click', () => {
    index = 0;
    byId('quiz-consent').checked = false;
    attemptId = null;
    renderQuestion();
  });
  byId('quiz-change-collection').addEventListener('click', () => show('start', 'quiz-title'));
  byId('quiz-receive').addEventListener('click', () => {
    for (const key of ['municipality', 'department']) {
      const input = byId(inputIds[key]);
      if (!input.value.trim() && !answers.locationUnknown) input.value = answers[key];
    }
    byId('quiz-timing').value = answers.timing;
    clearFieldErrors();
    byId('quiz-consent').checked = false;
    byId('quiz-submit-error').hidden = true;
    byId('quiz-submit-status').textContent = '';
    show('contact', 'quiz-contact-title');
  });
  byId('quiz-timing').addEventListener('change', event => { answers.timing = event.target.value; });
  byId('quiz-return').addEventListener('click', renderResult);
  function clearFieldErrors() {
    Object.entries(errorIds).forEach(([key, id]) => { byId(id).hidden = true; byId(inputIds[key]).removeAttribute('aria-invalid'); });
  }
  function displayFieldErrors(errors) {
    clearFieldErrors();
    let first;
    Object.entries(errors).forEach(([key, text]) => {
      if (!errorIds[key] || byId(inputIds[key]).disabled) return;
      byId(errorIds[key]).textContent = text;
      byId(errorIds[key]).hidden = false;
      byId(inputIds[key]).setAttribute('aria-invalid', 'true');
      first ||= byId(inputIds[key]);
    });
    first?.focus();
  }
  function setBusy(value) {
    busy = value;
    byId('quiz-contact-fields').disabled = value;
    byId('quiz-submit').disabled = value;
    byId('quiz-return').disabled = value;
    contactForm.setAttribute('aria-busy', String(value));
    byId('quiz-submit').firstElementChild.textContent = value ? 'Comprobando…' : 'Recibir mi propuesta';
  }
  contactForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(contactForm);
    const contact = { name: data.get('name') || '', email: data.get('email') || '', whatsapp: data.get('whatsapp') || '', municipality: data.get('municipality') || '', department: data.get('department') || '', timing: data.get('timing') || '', authorization: byId('quiz-consent').checked, website: data.get('website') || '' };
    const errors = domain.validateContact(contact);
    byId('quiz-submit-error').hidden = true;
    if (Object.keys(errors).length) {
      displayFieldErrors(errors);
      byId('quiz-submit-error').textContent = 'Revisa los campos señalados para continuar.';
      byId('quiz-submit-error').hidden = false;
      return;
    }
    clearFieldErrors();
    attemptId ||= window.crypto.randomUUID();
    let response;
    setBusy(true);
    try {
      // Integration boundary only. The current transport is unconditionally inert.
      const request = domain.proposalRequest(answers, contact, config, attemptId);
      response = await transport.submit(request);
    } catch { response = { ok: false, code: 'unavailable' }; }
    setBusy(false);
    byId('quiz-submit-status').textContent = '';
    byId('quiz-submit-error').textContent = response.code === 'disabled' ? 'El formulario aún no recibe solicitudes. No se han enviado ni guardado tus datos.' : 'El envío no está disponible. Puedes volver a tu síntesis.';
    byId('quiz-submit-error').hidden = false;
  });
  section.querySelectorAll('[data-collection-visual]').forEach(figure => {
    const image = figure.querySelector('img');
    const asset = config.collectionVisuals?.[figure.dataset.collectionVisual];
    const localAsset = value => typeof value === 'string' && /^\/assets\/[a-z0-9-]+\.webp$/.test(value);
    image.addEventListener('error', () => { image.hidden = true; figure.querySelector('.collection-image-fallback').hidden = false; });
    if (localAsset(asset?.src) && localAsset(asset?.smallSrc)) {
      image.srcset = `${asset.smallSrc} 768w, ${asset.src} 1448w`;
      image.src = asset.src;
    }
  });
  byId('quiz-application').hidden = false;
  byId('quiz-fallback').hidden = true;
  const requestedCollection = new URLSearchParams(window.location.search).get('coleccion');
  if (requestedCollection) {
    const link = collectionLinks.find(choice => new URL(choice.href).searchParams.get('coleccion') === requestedCollection);
    if (link) openCollection(link);
  }
  if (['#empieza', '#tu-proyecto'].includes(window.location.hash)) {
    const align = () => document.fonts.ready.then(() => window.requestAnimationFrame(() => window.requestAnimationFrame(() => section.scrollIntoView({ behavior: 'instant' }))));
    if (document.readyState === 'complete') align();
    else window.addEventListener('load', align, { once: true });
  }
})();
