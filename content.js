(function() {
    // ============================================================
    // 1. CONFIGURATION
    // ============================================================
    const CONFIG = {
        TOKENS_RATIO: 0.25,
        ENERGY_PER_1K: 0.0006,
        STATIC_KW: 0.250,
        LATENCY_AVG: 2.0 / 3600,
        PUE: 1.2,
        CARBON_INTENSITY: 475
    };

    // Nettoyage préventif
    const existingBadge = document.getElementById('ft-green-badge');
    if (existingBadge) existingBadge.remove();

    // ============================================================
    // 2. CRÉATION DE L'INTERFACE (CONTENEUR PRINCIPAL)
    // ============================================================
    const badge = document.createElement('div');
    badge.id = 'ft-green-badge';
    
    // Styles de base du conteneur (positionnement)
    badge.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 2147483647;
        font-family: 'Segoe UI', Arial, sans-serif;
        user-select: none; /* Empêche la sélection de texte pendant le drag */
        transition: transform 0.1s;
    `;

    // --- HTML INTERNE (Deux vues : Bulle vs Panneau) ---
    badge.innerHTML = `
        <div id="ft-bubble" style="
            display: none; 
            width: 50px; height: 50px; 
            background: #2e7d32; 
            border-radius: 50%; 
            box-shadow: 0 4px 10px rgba(0,0,0,0.3); 
            cursor: pointer; 
            align-items: center; 
            justify-content: center;
            font-size: 24px;
            color: white;
            border: 2px solid white;">
            🌱
        </div>

        <div id="ft-panel" style="
            background: rgba(255, 255, 255, 0.98);
            border: 1px solid #ccc;
            border-left: 5px solid #2e7d32;
            border-radius: 8px;
            padding: 12px;
            box-shadow: 0 5px 20px rgba(0,0,0,0.2);
            width: 220px;
            font-size: 13px;
            color: #333;
            cursor: grab;">
            
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; cursor: grab;">
                <strong style="color:#2e7d32; display:flex; align-items:center; gap:5px;">
                    🌱 Eco-Meter
                </strong>
                <div style="display:flex; gap:10px;">
                    <span id="ft-minimize-btn" title="Réduire" style="cursor:pointer; font-weight:bold; color:#666;">&minus;</span>
                    <span id="ft-close-btn" title="Fermer" style="cursor:pointer; font-weight:bold; color:#999;">&times;</span>
                </div>
            </div>
            
            <div style="display:flex; justify-content:space-between;">
                <span>Caractères:</span>
                <strong id="ft-chars">0</strong>
            </div>
            <div style="display:flex; justify-content:space-between;">
                <span>Tokens (est.):</span>
                <strong id="ft-tokens">0</strong>
            </div>
            
            <hr style="margin: 8px 0; border:0; border-top:1px solid #eee;">
            
            <div style="text-align:right;">
                Impact: <strong id="ft-carbon" style="font-size:16px; color:#d32f2f;">0.00</strong> <span style="font-size:10px;">gCO2e</span>
            </div>
        </div>
    `;

    document.body.appendChild(badge);

    // ============================================================
    // 3. LOGIQUE DE MINIMISATION / AGRANDISSEMENT
    // ============================================================
    const bubbleView = document.getElementById('ft-bubble');
    const panelView = document.getElementById('ft-panel');
    let isMinimized = false;

    function toggleView(minimize) {
        isMinimized = minimize;
        if (isMinimized) {
            panelView.style.display = 'none';
            bubbleView.style.display = 'flex';
        } else {
            bubbleView.style.display = 'none';
            panelView.style.display = 'block';
            updateMetrics(); // Mise à jour des chiffres à l'ouverture
        }
    }

    // Bouton "Moins" -> Réduire
    document.getElementById('ft-minimize-btn').addEventListener('click', (e) => {
        e.stopPropagation(); // Empêche de déclencher le drag
        toggleView(true);
    });

    // Clic sur la bulle -> Agrandir (Sauf si on drag)
    let isDraggingBubble = false;
    bubbleView.addEventListener('click', () => {
        if (!isDraggingBubble) toggleView(false);
    });

    // ============================================================
    // 4. LOGIQUE DRAGGABLE (DÉPLACER LA FENÊTRE)
    // ============================================================
    let isDragging = false;
    let startX, startY, initialLeft, initialTop;

    // Fonction commune pour démarrer le drag (sur bulle ou panneau)
    function startDrag(e) {
        // On ignore si on clique sur les boutons de fermeture
        if (e.target.id === 'ft-close-btn' || e.target.id === 'ft-minimize-btn') return;
        
        isDragging = true;
        isDraggingBubble = false; // Reset

        // Position initiale de la souris
        startX = e.clientX;
        startY = e.clientY;

        // Position actuelle de la div
        const rect = badge.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;

        badge.style.cursor = 'grabbing';
        panelView.style.cursor = 'grabbing';
    }

    function doDrag(e) {
        if (!isDragging) return;
        e.preventDefault();
        
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        // Si on bouge de plus de 5px, on considère que c'est un drag (pas un clic)
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            isDraggingBubble = true;
        }

        // Appliquer la nouvelle position
        badge.style.left = `${initialLeft + dx}px`;
        badge.style.top = `${initialTop + dy}px`;
        
        // Désactiver bottom/right pour éviter les conflits CSS
        badge.style.bottom = 'auto';
        badge.style.right = 'auto';
    }

    function stopDrag() {
        isDragging = false;
        badge.style.cursor = 'default';
        panelView.style.cursor = 'grab';
    }

    // Écouteurs pour le Drag
    badge.addEventListener('mousedown', startDrag);
    document.addEventListener('mousemove', doDrag);
    document.addEventListener('mouseup', stopDrag);


    // ============================================================
    // 5. MOTEUR DE CALCUL (Identique version précédente)
    // ============================================================
    function updateMetrics() {
        if (isMinimized) return; // Pas de calcul si réduit (économie CPU)

        let totalChars = document.body.innerText.length;
        const inputs = document.querySelectorAll('textarea, input[type="text"]');
        inputs.forEach(input => totalChars += input.value.length);

        const totalTokens = totalChars * CONFIG.TOKENS_RATIO;
        const eDynamic = (totalTokens / 1000) * CONFIG.ENERGY_PER_1K;
        const eStatic = CONFIG.LATENCY_AVG * CONFIG.STATIC_KW; 
        const totalEnergy = (eDynamic + eStatic) * CONFIG.PUE;
        const totalCarbon = totalEnergy * CONFIG.CARBON_INTENSITY;

        document.getElementById('ft-chars').innerText = totalChars.toLocaleString();
        document.getElementById('ft-tokens').innerText = Math.round(totalTokens).toLocaleString();
        
        const carbonDisplay = document.getElementById('ft-carbon');
        carbonDisplay.innerText = totalCarbon.toFixed(3);

        if (totalCarbon > 1.0) carbonDisplay.style.color = "#b71c1c";
        else carbonDisplay.style.color = "#2e7d32";
    }

    // ============================================================
    // 6. INITIALISATION
    // ============================================================
    document.addEventListener('keyup', updateMetrics);
    document.addEventListener('click', updateMetrics);
    
    // Fermeture définitive
    document.getElementById('ft-close-btn').addEventListener('click', () => badge.remove());
    
    // Premier calcul
    updateMetrics();

})();