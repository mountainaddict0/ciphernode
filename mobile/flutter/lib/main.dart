import 'dart:math';
import 'package:flutter/material.dart';

String generateNumericUid() {
  final rnd = Random.secure();
  final parts = List.generate(3, (_) => (rnd.nextInt(9000) + 1000).toString());
  return parts.join('-');
}

void main() {
  runApp(const CipherNodeFlutterSample());
}

class CipherNodeFlutterSample extends StatefulWidget {
  const CipherNodeFlutterSample({super.key});

  @override
  State<CipherNodeFlutterSample> createState() => _CipherNodeFlutterSampleState();
}

class _CipherNodeFlutterSampleState extends State<CipherNodeFlutterSample> {
  String localUid = generateNumericUid();
  final TextEditingController peerController = TextEditingController();
  String connectionStatus = 'disconnected';

  void rotateUid() {
    setState(() {
      localUid = generateNumericUid();
    });
  }

  void connectToPeer() {
    final peer = peerController.text.trim();
    setState(() {
      connectionStatus = peer.isEmpty ? 'invalid peer uid' : 'connected to $peer';
    });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      home: Scaffold(
        appBar: AppBar(title: const Text('CipherNode Flutter Sample')),
        body: Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Local UID', style: TextStyle(fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: SelectableText(localUid)),
                IconButton(
                  icon: const Icon(Icons.refresh),
                  tooltip: 'Rotate UID',
                  onPressed: rotateUid,
                ),
              ]),
              const SizedBox(height: 16),
              const Text('Peer UID', style: TextStyle(fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: TextField(controller: peerController)),
                ElevatedButton(onPressed: connectToPeer, child: const Text('Connect')),
              ]),
              const SizedBox(height: 16),
              Text('Status: $connectionStatus'),
              const SizedBox(height: 24),
              const Divider(),
              const SizedBox(height: 8),
              const Text('Notes', style: TextStyle(fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              const Text('This sample demonstrates generating numeric UIDs and a simple connect UI. Integrate WebSocket and cryptography parts as needed.'),
            ],
          ),
        ),
      ),
    );
  }
}
