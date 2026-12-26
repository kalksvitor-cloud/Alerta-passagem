// Aplica o tema guardado antes da primeira pintura, para a tela não piscar clara.
try { var t = localStorage.getItem('pulse:tema'); if (t === 'escuro' || t === 'sistema') document.documentElement.setAttribute('data-tema', t); } catch (e) { /* segue no claro */ }
