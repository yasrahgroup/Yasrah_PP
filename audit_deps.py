import os
import re
import glob

modules_path = "backend/java/src/main/java/com/project/modules"
modules = [d for d in os.listdir(modules_path) if os.path.isdir(os.path.join(modules_path, d))]

import_pattern = re.compile(r"import\s+com\.project\.modules\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_.]+);")

repo_violations = []
internal_violations = []
entity_mutation_violations = []
dependency_graph = {m: set() for m in modules}

for module in modules:
    module_dir = os.path.join(modules_path, module)
    java_files = glob.glob(os.path.join(module_dir, "**/*.java"), recursive=True)

    for file_path in java_files:
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()

        rel_path = os.path.relpath(file_path, modules_path)
        source_module = rel_path.split(os.sep)[0]

        imports = import_pattern.findall(content)
        for target_module, sub_path in imports:
            if target_module == source_module:
                continue

            dependency_graph[source_module].add(target_module)

            # 1. Repository injection check
            if "repository" in sub_path.lower():
                # Check if it's actually used as a field or constructor param
                repo_name = sub_path.split(".")[-1]
                if repo_name in content:
                    repo_violations.append({
                        "source": source_module,
                        "target": target_module,
                        "repo": repo_name,
                        "file": rel_path
                    })

            # 2. Internal package access check
            if ".internal." in f".{sub_path}.":
                internal_violations.append({
                    "source": source_module,
                    "target": target_module,
                    "path": sub_path,
                    "file": rel_path
                })

            # 3. Entity mutation check (importing entity/model and mutating/saving)
            if "domain.model" in sub_path or "entity" in sub_path.lower():
                # Check if entity is saved or mutated
                entity_name = sub_path.split(".")[-1]
                if entity_name in content and ("repository.save" in content or "set" in content):
                    entity_mutation_violations.append({
                        "source": source_module,
                        "target": target_module,
                        "entity": entity_name,
                        "file": rel_path
                    })

print("=== REPOSITORY VIOLATIONS ===")
for v in repo_violations:
    print(f"{v['source']} -> {v['target']} : {v['repo']} in {v['file']}")

print("\n=== INTERNAL PACKAGE VIOLATIONS ===")
for v in internal_violations:
    print(f"{v['source']} -> {v['target']} : {v['path']} in {v['file']}")

print("\n=== ENTITY MUTATION / REFERENCE VIOLATIONS ===")
for v in entity_mutation_violations:
    print(f"{v['source']} -> {v['target']} : {v['entity']} in {v['file']}")

# Detect cycles (Tarjan's or simple DFS)
def find_cycles(graph):
    cycles = []
    visited = set()
    stack = set()

    def dfs(node, path):
        visited.add(node)
        stack.add(node)
        path.append(node)

        for neighbor in graph.get(node, []):
            if neighbor not in visited:
                dfs(neighbor, path)
            elif neighbor in stack:
                cycle_start = path.index(neighbor)
                cycles.append(path[cycle_start:])

        stack.remove(node)
        path.pop()

    for node in graph:
        if node not in visited:
            dfs(node, [])
    return cycles

cycles = find_cycles(dependency_graph)
print("\n=== MODULE CYCLES ===")
unique_cycles = []
for c in cycles:
    # Normalize cycle representation
    min_val = min(c)
    idx = c.index(min_val)
    normalized = tuple(c[idx:] + c[:idx])
    if normalized not in unique_cycles and len(normalized) > 1:
        unique_cycles.append(normalized)

for uc in unique_cycles:
    print(" -> ".join(uc) + " -> " + uc[0])
