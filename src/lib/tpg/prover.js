/* eslint-disable @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-this-alias, @typescript-eslint/no-unused-vars, @typescript-eslint/restrict-plus-operands, quotes, @typescript-eslint/no-empty-function */
// TPG Prover - tableau prover as ES module
// Original: https://www.umsu.de/trees by Wolfgang Schwarz
// The tableau prover is MacLogic's long-standing adaptation of TPG and its
// proof search is unchanged; only the modelfinder (./modelfinder.js) tracks
// upstream TPG. Prover.nextStep budgets the modelfinder's CPU share
// (modelfinderShare) and yields via yieldToEventLoop.

import './array.js';
import { log } from './utils.js';
import { AtomicFormula, BinaryFormula, NegatedFormula, QuantifiedFormula, Formula } from './formula.js';
import { ModelFinder } from './modelfinder.js';

// Yield to the event loop and continue with <callback> as soon as possible.
// Nested setTimeout calls are clamped to >= 4ms by browsers (and to >= 1s in
// background tabs), which wasted a large share of the search time; a
// MessageChannel task is not clamped. setImmediate is used under Node (tests).
var yieldToEventLoop = (function() {
    if (typeof setImmediate === 'function') {
        return function(callback) { setImmediate(callback); };
    }
    if (typeof MessageChannel === 'function') {
        var channel = new MessageChannel();
        var queue = [];
        channel.port1.onmessage = function() {
            var callback = queue.shift();
            if (callback) callback();
        };
        return function(callback) {
            queue.push(callback);
            channel.port2.postMessage(null);
        };
    }
    return function(callback) { setTimeout(callback, 0); };
})();

// Helper function to format arrays with brackets consistently
// This ensures "[0,1]" format even if Array.prototype.toString override doesn't take effect
function arrayToString(arr) {
    if (arr && arr.isArray) {
        return '[' + arr.map(function(x) {
            return (x && x.isArray) ? arrayToString(x) : String(x);
        }).join(',') + ']';
    }
    return String(arr);
}

// ============================================================================
// NODE CLASS
// ============================================================================

function Node(formula, fromRule, fromNodes) {
    if (!formula) return;
    this.formula = formula;
    this.type = formula.type;
    this.id = Node.counter++;
    this.fromRule = fromRule || null;
    this.fromNodes = fromNodes || [];
    this.used = '';
}
Node.counter = 0;

Node.prototype.getExpansionTask = function() {
    var todo = {
        nextRule: Prover[this.type],
        priority: Prover[this.type].priority,
        args: [this]
    }
    if (this.type == 'gamma' && this.formula.string.includes('∃')) {
        todo.priority -= 0.5;
    }
    else if (this.type == 'modalGamma' && this.formula.string.includes('◇')) {
        todo.priority -= 0.5;
    }
    return todo;
}

Node.prototype.copy = function() {
    var res = new Node();
    res.formula = this.formula;
    res.fromRule = this.fromRule;
    res.fromNodes = this.fromNodes.copy();
    res.type = this.type;
    res.id = this.id;
    res.used = this.used;
    return res;
}

Node.prototype.toString = function() {
    return this.formula.toString();
}

// ============================================================================
// BRANCH CLASS
// ============================================================================

function Branch(tree, nodes, literals, freeVariables, todoList, closed) {
    this.tree = tree;
    this.nodes = nodes || [];
    this.literals = literals || [];
    this.freeVariables = freeVariables || [];
    this.todoList = todoList || [];
    this.closed = closed || false;
    this.id = 'b'+(Branch.counter++)+'.';
    this.string = '';
}
Branch.counter = 0;

Branch.prototype.newVariable = function(isWorldTerm) {
    var sym = isWorldTerm ? 'ζ' : 'ξ';
    var res = sym+'1';
    for (var i=this.freeVariables.length-1; i>=0; i--) {
        if (this.freeVariables[i][0] == sym) {
            res = sym+(this.freeVariables[i].substr(1)*1+1);
            break;
        }
    }
    this.freeVariables.push(res);
    return res;
}

Branch.prototype.tryClose = function(node, dontPrune) {
    log('checking if branch can be closed with '+node);
    var complFormula = (node.formula.operator == '¬') ? node.formula.sub : node.formula.negate();
    var complNode;
    for (var i=0; i<this.nodes.length; i++) {
        if (this.nodes[i].formula.equals(complFormula)) {
            if (this.nodes[i].used || !complNode) {
                complNode = this.nodes[i];
                if (complNode.used) break;
            }
        }
    }
    if (complNode) {
        log("+++ branch closed +++");
        this.tree.closeBranch(this, node, complNode);
        if (!dontPrune) {
            this.tree.prover.pruneAlternatives(this.tree);
        }
        return true;
    }
    return false;
}

Branch.prototype.unifierAffectsOtherBranches = function(unifier) {
    for (var j=0; j<this.tree.openBranches.length; j++) {
        var branch = this.tree.openBranches[j];
        if (branch == this) continue;
        for (var i=0; i<unifier.length; i+=2) {
            if (branch.freeVariables.includes(unifier[i])) return true;
        }
    }
    return false;
}

Branch.prototype.copy = function() {
    var res = new Branch(this.tree,
                         this.nodes.copy(),
                         this.literals.copy(),
                         this.freeVariables.copy(),
                         this.todoList.copy(),
                         this.closed);
    res.string = this.string;
    return res;
}

Branch.prototype.addNode = function(node, dontSkip) {
    var addToTodo = true;
    if (this.containsFormula(node.formula)) {
        if (dontSkip) addToTodo = false;
        else return null;
    }
    this.nodes.push(node);
    this.string += (this.string ? ',' : '')+node.formula.string;
    this.tree.string = this.tree.openBranches.map(function(b) { return b.string }).join('|');
    this.tree.numNodes++;
    if (node.type == 'literal') {
        this.literals.push(node);
    }
    if (!this.closed && addToTodo) {
        this.expandTodoList(node);
    }
    node.expansionStep = this.tree.prover.step;
    log(this.tree);
    return node;
}

Branch.prototype.containsFormula = function(formula) {
    for (var i=0; i<this.nodes.length; i++) {
        if (this.nodes[i].formula.string == formula.string) return true;
    }
    return false;
}

Branch.prototype.expandTodoList = function(node) {
    var todo = node.getExpansionTask();
    if (todo.nextRule == Prover.literal &&
        this.todoList[0] && this.todoList[0].nextRule == Prover.literal) {
        this.todoList[0].args.push(node);
    }
    else {
        for (var i=0; i<this.todoList.length; i++) {
            if (todo.priority <= this.todoList[i].priority) break;
        }
        this.todoList.insert(todo, i);
    }

    if (this.tree.parser.isModal) {
        if (this.nodes.length == 1) {
            this.addAccessibilityRuleApplications();
        }
        else if (node.formula.predicate == this.tree.parser.R) {
            this.addAccessibilityRuleApplications(node);
        }
    }
}

Branch.prototype.addAccessibilityRuleApplications = function(node) {
    for (var i=0; i<this.tree.prover.accessibilityRules.length; i++) {
        var rule = this.tree.prover.accessibilityRules[i];
        var pos = this.todoList.length;
        while (pos > 0 && this.todoList[pos-1].priority >= rule.priority) pos--;
        if (node) {
            if (node.formula.terms[0] != node.formula.terms[1]
                || rule.premiseCanBeReflexive) {
                this.todoList.insert(Prover.makeTodoItem(rule, [node]), pos);
            }
        }
        else {
            if (!rule.needsPremise) {
                this.todoList.insert(Prover.makeTodoItem(rule, []), pos);
            }
        }
    }
}

Branch.prototype.getClosingUnifiers = function(node) {
    log("checking if "+node+" can be made complementary with other node on the branch");
    var nodeAtom = node.formula.sub || node.formula;
    var unifiersHash = {};
    for (var i=this.literals.length-1; i>=0; i--) {
        var otherNode = this.literals[i];
        if (otherNode == node) continue;
        if (!otherNode.formula.sub == !node.formula.sub) continue;
        var otherAtom = otherNode.formula.sub || otherNode.formula;
        if (otherAtom.predicate != nodeAtom.predicate) continue;
        var u = Formula.unifyTerms(nodeAtom.terms, otherAtom.terms);
        log("unification with "+otherNode+" "+(u===false ? "impossible" : "possible: "+u));
        if (u.isArray) {
            unifiersHash[u.toString()] = u;
        }
    }

    if (nodeAtom.predicate == '=' && node.formula.sub) {
        log("checking if "+node+" can be turned into ¬(Φ=Φ)");
        var u = Formula.unifyTerms([nodeAtom.terms[0]], [nodeAtom.terms[1]]);
        if (u.isArray) {
            log("yes: "+u);
            unifiersHash[u.toString()] = u;
        }
    }
    return Object.values(unifiersHash);
}

Branch.prototype.toString = function() {
    return this.string;
}

// ============================================================================
// TREE CLASS
// ============================================================================

function Tree(prover) {
    if (!prover) return;
    this.prover = prover;
    this.parser = prover.parser;
    this.openBranches = [new Branch(this)];
    this.closedBranches = [];
    this.numNodes = 0;
    this.skolemSymbols = [];
    this.string = "";
    this.priority = 0;
}

Tree.prototype.addInitNodes = function(initFormulasNNF) {
    var initBranch = this.openBranches[0];
    for (var i=0; i<initFormulasNNF.length; i++) {
        var node = new Node(initFormulasNNF[i]);
        initBranch.addNode(node, 'evenIfDuplicate');
        initBranch.tryClose(node);
    }
}

Tree.prototype.closeBranch = function(branch, complementary1, complementary2) {
    log('closing branch '+branch)
    branch.closed = true;
    branch.todoList = [];
    this.markUsedNodes(branch, complementary1, complementary2);
    this.openBranches.remove(branch);
    this.closedBranches.push(branch);
    log(this);
    this.pruneBranch(branch, complementary1, complementary2);
    this.string = this.openBranches.map(function(b) { return b.string }).join('|');
    var priorityBoost = Math.min(1, (this.numNodes-this.priority)/30);
    this.priority += priorityBoost*Math.max(1, 4-this.openBranches.length);
    log(this);
}

Tree.prototype.markUsedNodes = function(branch, complementary1, complementary2) {
    var ancestors = [complementary1, complementary2];
    var n;
    while ((n = ancestors.shift())) {
        if (n.used.indexOf(branch.id) == -1) {
            n.used += branch.id;
            for (var i=0; i<n.fromNodes.length; i++) {
                ancestors.push(n.fromNodes[i]);
            }
        }
    }
}

Tree.prototype.pruneBranch = function(branch, complementary1, complementary2) {
    log("pruning tree after closing branch.");
    var obranches = this.openBranches.concat(this.closedBranches);
    obranches.remove(branch);
    for (var i=branch.nodes.length-1; i>0; i--) {
        for (var j=0; j<obranches.length; j++) {
            if (obranches[j].nodes[i] &&
                obranches[j].nodes[i] != branch.nodes[i] &&
                obranches[j].nodes[i].expansionStep == branch.nodes[i].expansionStep) {
                if (branch.nodes[i].used) {
                    if (!obranches[j].closed) return;
                }
                else {
                    log("removing branch "+obranches[j].id);
                    if (obranches[j].closed) {
                        this.closedBranches.remove(obranches[j]);
                        for (var k=0; k<i; k++) {
                            branch.nodes[k].used = branch.nodes[k].used.replace(obranches[j].id, '');
                        }
                    }
                    else {
                        this.openBranches.remove(obranches[j]);
                        obranches[j].removed = true;
                    }
                    this.numNodes -= (obranches[j].nodes.length - i);
                    log(this);
                }
            }
        }
        log("checking "+branch.nodes[i]);
        if (!this.nodeIsUsed(branch.nodes[i])) {
            this.removeNode(branch, i);
        }
    }
}

Tree.prototype.nodeIsUsed = function(node) {
    if (node.used) return true;
    var branches = this.openBranches.concat(this.closedBranches);
    for (var i=0; i<branches.length; i++) {
        for (var j=0; j<branches[i].nodes.length; j++) {
            if (branches[i].nodes[j].expansionStep == node.expansionStep
                && branches[i].nodes[j].used) {
                return true;
            }
        }
    }
    return false;
}

Tree.prototype.removeNode = function(branch, index) {
    log("removing node "+branch.nodes[index]);
    var node = branch.nodes[index];
    var branches = this.openBranches.concat(this.closedBranches);
    for (var i=0; i<branches.length; i++) {
        if (branches[i].nodes[index] == node) {
            branches[i].nodes.splice(index,1);
        }
        if (node.type == 'literal') {
            branches[i].literals.remove(node);
        }
    }
    this.numNodes--;
}

Tree.prototype.closeCloseableBranches = function() {
    log('checking for branches that can be closed without unification');
    var openBranches = this.openBranches.copy();
    for (var k=0; k<openBranches.length; k++) {
        var branch = openBranches[k];
        if (branch.removed) continue;
        N1LOOP:
        for (var i=branch.nodes.length-1; i>=0; i--) {
            var n1 = branch.nodes[i];
            if (n1.formula.sub && n1.formula.sub.predicate == '='
                && [n1.formula.sub.terms[0]].equals([n1.formula.sub.terms[1]])) {
                this.closeBranch(branch, n1, n1);
                break N1LOOP;
            }
            var n1negated = (n1.formula.operator == '¬');
            for (var j=i-1; j>=0; j--) {
                var n2 = branch.nodes[j];
                if (n2.formula.operator == '¬') {
                    if (n2.formula.sub.equals(n1.formula)) {
                        this.closeBranch(branch, n1, n2);
                        break N1LOOP;
                    }
                }
                else if (n1negated && n1.formula.sub.equals(n2.formula)) {
                    this.closeBranch(branch, n1, n2);
                    break N1LOOP;
                }
            }
        }
    }
}

Tree.prototype.getNumNodes = function() {
    try {
        return this.openBranches[0].todoList[0].args.newNodes.length +
            this.numNodes;
    }
    catch {
        return this.numNodes;
    }
}

Tree.prototype.copy = function() {
    var ntree = new Tree();
    var nodemap = {}
    ntree.prover = this.prover;
    ntree.parser = this.parser;
    ntree.numNodes = this.numNodes;
    ntree.skolemSymbols = this.skolemSymbols.copy();
    ntree.openBranches = [];
    for (var i=0; i<this.openBranches.length; i++) {
        ntree.openBranches.push(copyBranch(this.openBranches[i]));
    }
    ntree.closedBranches = [];
    for (var i=0; i<this.closedBranches.length; i++) {
        ntree.closedBranches.push(copyBranch(this.closedBranches[i]));
    }
    ntree.string = this.string;
    ntree.priority = this.priority;
    return ntree;

    function copyBranch(orig) {
        var nodes = [];
        var literals = [];
        var todoList = [];
        for (var i=0; i<orig.nodes.length; i++) {
            nodes.push(copyNode(orig.nodes[i]));
        }
        for (var i=0; i<orig.literals.length; i++) {
            literals.push(nodemap[orig.literals[i].id]);
        }
        for (var i=0; i<orig.todoList.length; i++) {
            var todo = {
                nextRule: orig.todoList[i].nextRule,
                priority: orig.todoList[i].priority
            };
            todo.args = orig.todoList[i].args.map(function(n) { return nodemap[n.id] });
            todoList.push(todo);
        }
        var b = new Branch(ntree, nodes, literals,
                           orig.freeVariables.copy(),
                           todoList, orig.closed);
        b.id = orig.id;
        b.string = orig.string;
        return b;
    }

    function copyNode(orig) {
        if (nodemap[orig.id]) return nodemap[orig.id];
        var n = new Node();
        n.formula = orig.formula;
        n.fromRule = orig.fromRule;
        n.fromNodes = [];
        for (var i=0; i<orig.fromNodes.length; i++) {
            n.fromNodes.push(nodemap[orig.fromNodes[i].id]);
        }
        n.type = orig.type;
        n.expansionStep = orig.expansionStep;
        n.used = orig.used;
        n.id = orig.id;
        n.instanceTerm = orig.instanceTerm;
        nodemap[orig.id] = n;
        return n;
    }
}

Tree.prototype.applySubstitution = function(sub) {
    var branches = this.openBranches.concat(this.closedBranches);
    for (var i=0; i<sub.length; i+=2) {
        var nodeProcessed = {};
        for (var b=0; b<branches.length; b++) {
            for (var n=branches[b].nodes.length-1; n>=0; n--) {
                var node = branches[b].nodes[n];
                if (nodeProcessed[node.id]) break;
                node.formula = node.formula.substitute(sub[i], sub[i+1]);
                if (node.instanceTerm) {
                    node.instanceTerm = Formula.substituteInTerm(node.instanceTerm, sub[i], sub[i+1]);
                }
                nodeProcessed[node.id] = true;
            }
            branches[b].freeVariables.remove(sub[i]);
            branches[b].freeVariables.extendNoDuplicates(collectFreeVariables(sub[i+1]));
        }
    }
    for (var b=0; b<this.openBranches.length; b++) {
        this.openBranches[b].string = this.openBranches[b].nodes.map(function(n){
            return n.formula.string
        }).join(',');
    }
    this.string = this.openBranches.map(function(b) { return b.string }).join('|');

    function collectFreeVariables(term) {
        if (typeof term === 'string') {
            return (term[0] === 'ξ' || term[0] === 'ζ') ? [term] : [];
        }
        return term.reduce((res, t) => res.concat(collectFreeVariables(t)), []);
    }
}

Tree.prototype.newFunctionSymbol = function(isWorldTerm) {
    var sym = isWorldTerm ? 'ω' : 'φ';
    var res = sym+'1';
    for (var i=this.skolemSymbols.length-1; i>=0; i--) {
        if (this.skolemSymbols[i][0] == sym) {
            res = sym+(this.skolemSymbols[i].substr(1)*1+1);
            break;
        }
    }
    this.skolemSymbols.push(res);
    return res;
}

Tree.prototype.newWorldName = function() {
    return this.newFunctionSymbol(true);
}

Tree.prototype.toString = function() {
    return "[Tree with "+this.openBranches.length+" open branches]";
}

// ============================================================================
// PROVER CLASS
// ============================================================================

export function Prover(initFormulas, parser, accessibilityConstraints) {
    log("*** initializing prover");

    parser = parser.copy();
    this.parser = parser;
    this.initFormulas = initFormulas;
    this.initFormulasNonModal = initFormulas;
    this.accessibilityRules = [];
    if (parser.isModal) {
        this.initFormulasNonModal = initFormulas.map(function(f) {
            return parser.translateFromModal(f);
        });
        if (accessibilityConstraints) {
            this.s5 = accessibilityConstraints.includes('universality');
            if (!this.s5) {
                this.accessibilityRules = accessibilityConstraints.map(function(s) {
                    return Prover[s];
                });
            }
        }
    }
    this.initFormulasNNF = this.initFormulasNonModal.map(function(f){
        return f.nnf();
    });
    log('initFormulas in NNF: '+this.initFormulasNNF);

    this.pauseLength = 5;
    this.computationLength = 20;
    // Share of CPU time for the modelfinder relative to the tableau (0.25 =
    // modelfinder gets at most 1/4 as much time as the tableau). The upstream
    // modelfinder's steps are far more expensive than the old one's, so one
    // modelfinder step per tableau step would starve proof search.
    this.modelfinderShare = 0.25;
    this.tableauTime = 0;
    this.modelfinderTime = 0;
    this.step = 0;
    this.tree = new Tree(this);
    this.depthLimit = 2;
    this.alternatives = [this.tree];
    this.curAlternativeIndex = 0;
    this.tree.addInitNodes(this.initFormulasNNF)

    log("initializing modelfinder")
    var mfParser = parser.copy();
    if (accessibilityConstraints) {
        var name2fla = {
            "universality": "∀v∀uRvu",
            "reflexivity": "∀vRvv",
            "symmetry": "∀v∀u(Rvu→Ruv)",
            "transitivity": "∀v∀u∀t(Rvu→(Rut→Rvt))",
            "euclidity": "∀v∀u∀t(Rvu→(Rvt→Rut))",
            "seriality": "∀v∃uRvu"
        };
        var accessibilityFormulas = accessibilityConstraints.map(function(s) {
            return mfParser.parseAccessibilityFormula(name2fla[s]).nnf();
        });
        this.modelfinder = new ModelFinder(
            this.initFormulasNNF,
            mfParser,
            accessibilityFormulas,
            this.s5
        );
    }
    else {
        this.modelfinder = new ModelFinder(this.initFormulasNNF, mfParser);
    }
    this.counterModel = null;

    this.start = function() {
        this.lastBreakTime = performance.now();
        this.nextStep();
    };

    this.stop = function() {
        this.stopTimeout = true;
    };

    this.onfinished = function(treeClosed) {};
    this.status = function(str) {};
}

Prover.prototype.nextStep = function() {
    // MacLogic: the steps taken between two yields to the event loop run in this loop. Upstream
    // recursed for each step (`this.nextStep()`), which nests one stack frame per step for up to
    // `computationLength` ms and can overflow the stack when steps are cheap.
    while (true) {
        this.step++;
        log('*** prover step '+this.step);

        if (this.tree.openBranches.length == 0) {
            log('tree closed');
            return this.onfinished(1);
        }

        this.status('step '+this.step);

        if (this.limitReached()) {
            log(" * limit "+this.depthLimit+" reached");
            if (this.curAlternativeIndex < this.alternatives.length-1) {
                this.curAlternativeIndex++;
            }
            else {
                this.depthLimit += 2 + Math.floor(this.step/500);
                this.curAlternativeIndex = 0;
            }
            this.tree = this.alternatives[this.curAlternativeIndex];
            continue; // MacLogic: was `return this.nextStep()`
        }

        var t0 = performance.now();
        var todo = this.tree.openBranches[0].todoList.shift();
        if (todo) {
            log(this.step+'. Expanding '+todo.args);
            todo.nextRule(this.tree.openBranches[0], todo.args);
        }
        else if (this.alternatives.length > 1) {
            log("nothing left to do on this alternative, trying next");
            this.discardCurrentAlternative();
        }

        var t1 = performance.now();
        this.tableauTime += t1 - t0;

        // Search for a countermodel, within the modelfinder's share of CPU time
        // (or without limit once the tableau has nothing left to do).
        var tableauDone = !todo && this.alternatives.length <= 1;
        if (tableauDone || this.modelfinderTime <= this.modelfinderShare * this.tableauTime) {
            var found = this.modelfinder.nextStep();
            this.modelfinderTime += performance.now() - t1;
            if (found) {
                this.counterModel = this.modelfinder.model;
                return this.onfinished(0);
            }
        }

        // If tableau is complete (nothing to do, no alternatives) and modelfinder hasn't found
        // a model yet, check if we should give up
        if (!todo && this.alternatives.length <= 1) {
            if (this.modelfinder.domainLimitReached) {
                // Tableau complete AND modelfinder exhausted - no finite countermodel exists
                log("tableau complete and modelfinder domain limit reached - no finite countermodel");
                this.counterModel = null;
                return this.onfinished(0);
            }
            // Modelfinder is still searching - continue on next iteration
            log("tableau complete, continuing modelfinder search for minimal model");
        }

        // Check if we've been stopped (e.g., by timeout)
        if (this.stopTimeout) {
            this.stopTimeout = false;
            log("prover stopped by timeout");
            this.counterModel = null;
            return this.onfinished(0);
        }

        var timeSinceBreak = performance.now() - this.lastBreakTime;
        // Always yield to event loop periodically to allow timeout to fire
        if (timeSinceBreak > this.computationLength) {
            yieldToEventLoop(function(){
                this.lastBreakTime = performance.now();
                this.nextStep();
            }.bind(this));
            return;
        }
        // MacLogic: was `else { this.nextStep(); }`; the loop takes the next step.
    }
}

Prover.prototype.limitReached = function() {
    var complexity = this.tree.getNumNodes() - this.tree.priority;
    return complexity >= this.depthLimit;
}

Prover.prototype.useTree = function(tree, index) {
    if (index !== undefined) {
        this.alternatives.splice(index, 0, tree);
        this.curAlternativeIndex = index;
    }
    else {
        this.alternatives[this.curAlternativeIndex] = tree;
    }
    this.tree = tree
}

Prover.prototype.storeAlternatives = function(altTrees) {
    log("storing "+altTrees.length+" alternatives");
    var insertPosition = this.curAlternativeIndex+1;
    for (var i=0; i<altTrees.length; i++) {
        this.alternatives.splice(insertPosition, 0, altTrees[i]);
        this.pruneAlternatives(altTrees[i]);
        if (!altTrees[i].removed) {
            insertPosition++;
        }
    }
}

Prover.prototype.pruneAlternatives = function(tree) {
    log("pruning alternatives after adding "+tree);
    for (var i=0; i<this.alternatives.length; i++) {
        if (this.alternatives[i] == tree) continue;
        var keepWhich = this.keepWhichTree(tree, this.alternatives[i]);
        var keepTree = keepWhich[0];
        var keepAlt = keepWhich[1];
        if (!keepTree) {
            log("removing tree in favour of alternative");
            this.removeAlternative(this.alternatives.indexOf(tree));
            return;
        }
        else if (!keepAlt) {
            log("removing alternative in favour of tree");
            this.removeAlternative(i);
            i--;
        }
    }
}

Prover.prototype.keepWhichTree = function(tree, altTree) {
    if (altTree.string == tree.string) {
        if (tree.openBranches[0].todoList[0].nextRule != altTree.openBranches[0].todoList[0].nextRule ||
            tree.openBranches[0].todoList[0].args != altTree.openBranches[0].todoList[0].args) {
            return [true, true];
        }
        else if (tree.numNodes < altTree.numNodes) {
            return [true, false];
        }
        else {
            return [false, true];
        }
    }
    var tol = tree.openBranches.length;
    var atol = altTree.openBranches.length;
    if (tol == 0) return [true, false];
    if (atol == 0) return [false, true];
    var offset = 1;
    while (tree.openBranches[tol-offset].string == altTree.openBranches[atol-offset].string) {
        if (offset == tol) return [true, false];
        else if (offset == atol) return [false, true];
        offset++;
    }
    var tbranch = tree.openBranches[tol-offset];
    var atbranch = altTree.openBranches[atol-offset];
    if ((offset == atol || offset == tol) &&
        tbranch.string.startsWith(atbranch.string)) {
        return [true, false];
    }
    else if ((offset == tol || offset == atol) &&
             atbranch.string.startsWith(tbranch.string)) {
        return [false, true];
    }
    return [true, true];
}

Prover.prototype.removeAlternative = function(index) {
    log("removing alternative "+index+" of "+this.alternatives.length);
    this.alternatives[index].removed = true;
    if (index == this.curAlternativeIndex) {
        this.discardCurrentAlternative();
    }
    else {
        this.alternatives.splice(index, 1);
        if (index < this.curAlternativeIndex) {
            this.curAlternativeIndex--;
        }
    }
}

Prover.prototype.discardCurrentAlternative = function() {
    this.alternatives.splice(this.curAlternativeIndex, 1);
    if (this.curAlternativeIndex == this.alternatives.length) {
        this.curAlternativeIndex = 0;
    }
    if (this.alternatives.length) {
        this.tree = this.alternatives[this.curAlternativeIndex];
    }
}

// ============================================================================
// PROVER RULES
// ============================================================================

Prover.alpha = function(branch, nodeList) {
    log('alpha '+nodeList[0]);
    var node = nodeList[0];
    var subnode1 = new Node(node.formula.sub1, Prover.alpha, nodeList);
    var subnode2 = new Node(node.formula.sub2, Prover.alpha, nodeList);
    branch.addNode(subnode1, 'addEvenIfDuplicate');
    branch.addNode(subnode2, 'addEvenIfDuplicate');
    branch.tryClose(subnode1);
    if (!branch.closed) branch.tryClose(subnode2);
}
Prover.alpha.priority = 1;
Prover.alpha.toString = function() { return 'alpha' }

Prover.beta = function(branch, nodeList) {
    log('beta '+nodeList[0]);
    var node = nodeList[0];
    var newbranch = branch.copy();
    branch.tree.openBranches.unshift(newbranch);
    // Try to tackle simpler branch first (from original TPG):
    var re = /[∧∨↔→∀∃□◇]/g;
    var complexity1 = (node.formula.sub1.string.match(re) || []).length;
    var complexity2 = (node.formula.sub2.string.match(re) || []).length;
    if (complexity2 < complexity1) {
        var subnode1 = new Node(node.formula.sub1, Prover.beta, nodeList);
        var subnode2 = new Node(node.formula.sub2, Prover.beta, nodeList);
    }
    else {
        var subnode2 = new Node(node.formula.sub1, Prover.beta, nodeList);
        var subnode1 = new Node(node.formula.sub2, Prover.beta, nodeList);
    }
    branch.addNode(subnode1, 'addEvenIfDuplicate');
    newbranch.addNode(subnode2, 'addEvenIfDuplicate');
    branch.tryClose(subnode1, 'dontPruneAlternatives');
    newbranch.tryClose(subnode2);
}
Prover.beta.priority = 9;
Prover.beta.toString = function() { return 'beta' }

Prover.gamma = function(branch, nodeList, matrix) {
    log('gamma '+nodeList[0]);
    var fromModalGamma = (matrix != undefined);
    var node = nodeList[0];
    var newVariable = branch.newVariable(matrix);
    var matrix = matrix || node.formula.matrix;
    var newFormula = matrix.substitute(node.formula.variable, newVariable);
    var newNode = new Node(newFormula, Prover.gamma, nodeList);
    newNode.instanceTerm = newVariable;
    branch.addNode(newNode);
    branch.tryClose(newNode);
    if (!fromModalGamma && newNode.type != 'gamma') {
        var outer = node;
        while (outer.fromRule == Prover.gamma) outer = outer.fromNodes[0];
        var priority = 9;
        branch.todoList.push(Prover.makeTodoItem(Prover.gamma, [outer], priority));
    }
}
Prover.gamma.priority = 8;
Prover.gamma.toString = function() { return 'gamma' }

Prover.delta = function(branch, nodeList, matrix) {
    log('delta '+nodeList[0]);
    var node = nodeList[0];
    var funcSymbol = branch.tree.newFunctionSymbol(matrix);
    if (branch.freeVariables.length > 0) {
        if (branch.tree.prover.s5) {
            var skolemTerm = branch.freeVariables.filter(function(v) {
                return v[0] == (matrix ? 'ζ' : 'ξ');
            });
        }
        else {
            var skolemTerm = branch.freeVariables.copy();
        }
        skolemTerm.unshift(funcSymbol);
    }
    else {
        var skolemTerm = funcSymbol;
    }
    var matrix = matrix || node.formula.matrix;
    var newFormula = matrix.substitute(node.formula.variable, skolemTerm);
    var newNode = new Node(newFormula, Prover.delta, nodeList);
    newNode.instanceTerm = skolemTerm;
    branch.addNode(newNode);
    branch.tryClose(newNode);
}
Prover.delta.priority = 2;
Prover.delta.toString = function() { return 'delta' }

Prover.literal = function(branch, nodeList) {
    var tree = branch.tree;
    var prover = tree.prover;
    var unifiers = [];
    for (var i=0; i<nodeList.length; i++) {
        unifiers.extendNoDuplicates(branch.getClosingUnifiers(nodeList[i]));
    }
    var altTrees = [];
    var localTree = null;
    for (var i=0; i<unifiers.length; i++) {
        log("processing unifier on new tree: "+unifiers[i]);
        var altTree = tree.copy();
        altTree.applySubstitution(unifiers[i]);
        altTree.closeCloseableBranches();
        if (altTree.openBranches.length == 0) {
            log('tree closes, stopping proof search');
            prover.useTree(altTree);
            return;
        }
        if (!localTree) {
            if (!branch.unifierAffectsOtherBranches(unifiers[i])) {
                log("That unifier didn't affect other branches.");
                localTree = altTree;
            }
            else {
                altTrees.push(altTree);
            }
        }
    }
    if (localTree) {
        log("continuing with unifier that doesn't affect other branches");
        prover.useTree(localTree);
        prover.pruneAlternatives(localTree);
        return;
    }
    if (!altTrees.length) {
        return;
    }
    if (branch.todoList.length) {
        log("unifier applied on new tree; saving original tree as alternative");
        altTrees.push(tree);
    }
    var curTreeIndex = prover.curAlternativeIndex;
    prover.alternatives.splice(curTreeIndex, 1);
    if (altTrees.length) {
        do {
            var newTree = altTrees.shift();
            prover.useTree(newTree, curTreeIndex);
            prover.pruneAlternatives(newTree);
        } while (newTree.removed && altTrees.length);
        if (altTrees.length) {
            prover.storeAlternatives(altTrees);
        }
    }
}
Prover.literal.priority = 0;
Prover.literal.toString = function() { return 'literal' };

Prover.makeTodoItem = function(nextRule, args, priority) {
    return {
        nextRule: nextRule,
        priority: priority || nextRule.priority,
        args: args
    }
}
export { Tree, Branch, Node };
